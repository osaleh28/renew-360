import assert from "node:assert/strict";
import test from "node:test";
import {
  currentLevel, emptyNavigation, getActiveAttempt, getConcernStatus, getNextLevel, getNextPathways, getUnsuccessfulEvent,
  hasReportedVisit, isUnsuccessful, navigationStorageKey, readNavigation, reportProgress, reportUnsuccessful,
  setConcernStatus, simulateVerification, suggestProvider, type CareNavigation,
} from "./care-navigation.ts";

const placeA = "ChIJplaceAAAAAAAAA";
const placeB = "ChIJplaceBBBBBBBBB";

function start() {
  const route = suggestProvider(emptyNavigation("DEMO-001"), "a1", "clinic", { source: "google", placeId: placeA }, 1000);
  assert.ok(route);
  return route;
}

function must(value: CareNavigation | undefined) {
  assert.ok(value);
  return value;
}

test("the five levels stay distinct: suggested, contacted, scheduled, and visited are patient-reported steps in order", () => {
  let route = start();
  const attempt = () => route.attempts[0];
  assert.equal(currentLevel(attempt()), "suggested");
  assert.equal(reportProgress(route, "a1", "scheduled", 2000), undefined, "cannot skip the contact attempt");
  assert.equal(reportProgress(route, "a1", "visited", 2000), undefined);
  route = must(reportProgress(route, "a1", "contacted", 2000));
  route = must(reportProgress(route, "a1", "scheduled", 3000, "2026-12-16"));
  assert.deepEqual(attempt().events.at(-1), { type: "scheduled", at: 3000, appointmentDate: "2026-12-16" });
  route = must(reportProgress(route, "a1", "visited", 4000));
  assert.equal(currentLevel(attempt()), "visited");
  assert.equal(getNextLevel(attempt()), "verified");
});

test("verification is never patient-reported and is always marked simulated", () => {
  let route = start();
  assert.equal(simulateVerification(route, "a1", 2000), undefined, "only after a reported visit");
  // @ts-expect-error The patient-reporting path does not accept the verified level.
  assert.equal(reportProgress(route, "a1", "verified", 2000), undefined);
  for (const level of ["contacted", "scheduled", "visited"] as const) route = must(reportProgress(route, "a1", level, 2000));
  route = must(simulateVerification(route, "a1", 5000));
  assert.deepEqual(route.attempts[0].events.at(-1), { type: "verified", at: 5000, simulated: true });
  assert.equal(getNextLevel(route.attempts[0]), undefined);
  assert.equal(simulateVerification(route, "a1", 6000), undefined);
});

test("an unavailable clinic is recorded as a contact attempt, kept in history, and frees the route for another pathway", () => {
  let route = start();
  route = must(reportUnsuccessful(route, "a1", "not-accepting", 2000));
  const [attempt] = route.attempts;
  assert.ok(isUnsuccessful(attempt));
  assert.deepEqual(attempt.events.map(({ type }) => type), ["suggested", "contacted", "unsuccessful"]);
  assert.deepEqual(getUnsuccessfulEvent(attempt), { type: "unsuccessful", at: 2000, reason: "not-accepting", level: "contacted" });
  assert.equal(getActiveAttempt(route), undefined);
  assert.equal(reportProgress(route, "a1", "scheduled", 3000), undefined, "a closed attempt cannot move forward");
  assert.equal(reportUnsuccessful(route, "a1", "other", 3000), undefined);

  route = must(suggestProvider(route, "a2", "clinic", { source: "google", placeId: placeB }, 3000));
  assert.equal(route.attempts.length, 2, "the unsuccessful attempt is preserved");
  assert.equal(getActiveAttempt(route)?.id, "a2");
  assert.equal(suggestProvider(route, "a3", "clinic", { source: "directory", directoryId: "211-local-help" }, 4000), undefined,
    "one active attempt at a time");
});

test("a cancelled appointment closes the attempt at the scheduled level; a completed visit cannot be marked unsuccessful", () => {
  let route = start();
  route = must(reportProgress(route, "a1", "contacted", 2000));
  route = must(reportProgress(route, "a1", "scheduled", 3000));
  route = must(reportUnsuccessful(route, "a1", "cancelled", 4000));
  assert.equal(getUnsuccessfulEvent(route.attempts[0])?.level, "scheduled");
  assert.equal(route.attempts[0].events.filter(({ type }) => type === "contacted").length, 1);

  let visited = start();
  for (const level of ["contacted", "scheduled", "visited"] as const) visited = must(reportProgress(visited, "a1", level, 2000));
  assert.equal(reportUnsuccessful(visited, "a1", "other", 3000), undefined);
});

test("next pathways skip tried providers and offer a pharmacy route while medication concerns stay open", () => {
  let route = start();
  route = must(reportUnsuccessful(route, "a1", "not-accepting", 2000));
  const next = getNextPathways(route, { need: "clinic", googlePlaceIds: [placeA, placeB], hasOpenMedicationConcerns: true });
  assert.deepEqual(next[0], { kind: "switch-need", need: "pharmacy" });
  assert.deepEqual(next[1], { kind: "google", need: "clinic", placeId: placeB });
  assert.ok(!next.some((item) => item.kind === "google" && item.placeId === placeA));
  assert.ok(next.some((item) => item.kind === "directory" && item.directoryId === "hrsa-health-center"));
  assert.ok(!getNextPathways(route, { need: "clinic", hasOpenMedicationConcerns: false }).some(({ kind }) => kind === "switch-need"));
  assert.ok(getNextPathways(route, { need: "pharmacy" }).every((item) => item.need === "pharmacy"));
});

test("medication concerns stay open until a visit is reported and the patient marks them discussed", () => {
  let route = start();
  assert.equal(getConcernStatus(route, "finding:x"), "open");
  assert.equal(setConcernStatus(route, "finding:x", "discussed"), undefined);
  route = must(reportUnsuccessful(route, "a1", "no-answer", 2000));
  assert.equal(getConcernStatus(route, "finding:x"), "open", "a failed attempt does not resolve anything");
  assert.equal(hasReportedVisit(route), false);

  route = must(suggestProvider(route, "a2", "clinic", { source: "google", placeId: placeB }, 3000));
  for (const level of ["contacted", "scheduled", "visited"] as const) route = must(reportProgress(route, "a2", level, 4000));
  route = must(setConcernStatus(route, "finding:x", "discussed"));
  assert.equal(getConcernStatus(route, "finding:x"), "discussed");
  assert.equal(getConcernStatus(route, "supply:y"), "open");
});

test("saved routes store only place IDs and reject tampered or unsupported data", () => {
  let route = start();
  route = must(reportUnsuccessful(route, "a1", "coverage", 2000));
  const raw = JSON.stringify(route);
  assert.deepEqual(readNavigation(raw, "DEMO-001"), route);
  assert.doesNotMatch(raw, /name|address|phone/i, "no Google listing content is saved");
  assert.match(navigationStorageKey("DEMO-001"), /^renew360:/);

  const empty = emptyNavigation("DEMO-001");
  assert.deepEqual(readNavigation(raw, "OTHER"), emptyNavigation("OTHER"));
  assert.deepEqual(readNavigation("not json", "DEMO-001"), empty);
  const tampered = (change: (value: CareNavigation & Record<string, unknown>) => void) => {
    const copy = structuredClone(route) as CareNavigation & Record<string, unknown>;
    change(copy);
    return readNavigation(JSON.stringify(copy), "DEMO-001");
  };
  assert.deepEqual(tampered((value) => { value.attempts[0].events.push({ type: "verified", at: 3000 } as never); }), empty,
    "an unmarked verification is rejected");
  assert.deepEqual(tampered((value) => { value.attempts[0].provider = { source: "google", placeId: "<script>" }; }), empty);
  assert.deepEqual(tampered((value) => { value.attempts[0].events[2] = { type: "unsuccessful", at: 2000, reason: "bribe", level: "contacted" } as never; }), empty);
  assert.deepEqual(tampered((value) => { value.concerns = { "finding:x": "verified" } as never; }).concerns, {});
});
