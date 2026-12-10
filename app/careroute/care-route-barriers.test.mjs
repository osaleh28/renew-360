import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { Children, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { getBarrierSituation, getBarrierSituations, healthcareBarrierStorageKey, isSameBarrier, readBarriers } from "../components/healthcare-barrier-storage.ts";
import { buildHealthcareAccessPlan } from "./healthcare-access-plan.ts";
import { getHealthcareResourceLinks } from "./healthcare-resources.ts";
import { accessProgressKey, readActionStatus, removeAccessProgress } from "./healthcare-access-progress.ts";

const componentUrl = new URL("./care-route-barriers.tsx", import.meta.url);
const testComponents = new Set([
  componentUrl.href,
  new URL("./barrier-resources.tsx", import.meta.url).href,
  new URL("./resource-location.tsx", import.meta.url).href,
]);
const hook = registerHooks({
  load(url, context, nextLoad) {
    if (!testComponents.has(url)) return nextLoad(url, context);
    const { outputText: source } = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
    });
    return { format: "module", shortCircuit: true, source };
  },
});
const { CareRouteActionStep, CareRouteBarrierList, CareRoutePlanList } = await import(componentUrl.href);
hook.deregister();

function render(snapshot, demoBarriers = []) {
  return renderToStaticMarkup(createElement(CareRouteBarrierList, { entries: readBarriers(snapshot, demoBarriers) }));
}

test("displays all saved healthcare barrier descriptions with their recorded categories", () => {
  const html = render(JSON.stringify([
    { id: "one", type: "Insurance coverage", description: "No health insurance" },
    { id: "two", type: "Documentation or identification", description: "No government-issued ID" },
    { id: "three", type: "Transportation", description: "Transportation difficulties" },
    { id: "four", type: "Other", description: "No primary care provider" },
    { id: "five", type: "Medication access", description: "Difficulty accessing medications" },
  ]));
  for (const text of ["No health insurance", "No government-issued ID", "Transportation difficulties",
    "No primary care provider", "Difficulty accessing medications"]) assert.ok(html.includes(text), text);
  assert.match(html, /<h3[^>]*>No primary care provider<\/h3>/);
  assert.equal([...html.matchAll(/<li\b/g)].length, 5);
});

test("shows an empty state and respects an explicitly deleted list over demo defaults", () => {
  for (const html of [render(null), render("[]", ["Transportation"])]) {
    assert.match(html, /No healthcare barriers have been entered/);
    assert.doesNotMatch(html, /<li\b|Transportation/);
  }
});

test("reads edits from the dashboard key and keeps patient lists separate", () => {
  const key = healthcareBarrierStorageKey("DEMO-001");
  assert.equal(key, "renew360:healthcare-barriers:DEMO-001");
  const storage = new Map([
    [key, '[{"id":"saved-a","type":"Transportation","description":"Bus route unavailable"}]'],
    [healthcareBarrierStorageKey("DEMO-002"), '[{"id":"saved-b","type":"Insurance coverage","description":"Other fictional patient barrier"}]'],
  ]);
  const view = (id) => render(storage.get(healthcareBarrierStorageKey(id)) ?? null);

  assert.match(view("DEMO-001"), /Bus route unavailable/);
  storage.set(key, '[{"id":"saved-a","type":"Transportation","description":"Bus route changed"}]');
  assert.match(view("DEMO-001"), /Bus route changed/);
  assert.doesNotMatch(view("DEMO-001"), /Bus route unavailable|Other fictional patient barrier/);
  assert.match(view("DEMO-002"), /Other fictional patient barrier/);
  storage.set(key, "[]");
  assert.match(view("DEMO-001"), /No healthcare barriers have been entered/);
});

test("handles malformed browser data using only the existing demo fallback", () => {
  for (const snapshot of ["{", "null", "{}", '[{"id":"a","type":"Transportation","description":4}]',
    '[{"id":"a","type":"Unknown category"}]']) {
    assert.match(render(snapshot), /No healthcare barriers have been entered/);
    const html = render(snapshot, ["No primary care provider"]);
    assert.match(html, /<h3[^>]*>No primary care provider<\/h3>/);
    assert.doesNotMatch(html, /Unknown category|Transportation/);
  }
});

test("uses one column at mobile widths and wraps long saved entries", () => {
  const description = "FictionalLongDescription".repeat(15);
  const html = render(JSON.stringify([{ id: "long", type: "Transportation", description }]));
  assert.match(html, /<ul[^>]*class="[^"]*\bgrid-cols-1\b[^"]*\bmd:grid-cols-2\b/);
  assert.match(html, /<li[^>]*class="[^"]*\bmin-w-0\b/);
  assert.match(html, /<p[^>]*class="[^"]*\bwrap-anywhere\b/);
  assert.ok(html.includes(description));
});

const guidanceCases = [
  {
    type: "Insurance coverage", description: "No health insurance",
    primary: "Ask a community health center about services for uninsured patients and possible sliding-fee options.",
    alternative: "Ask a reentry organization or community navigator about other healthcare access programs.",
  },
  {
    type: "Documentation or identification", description: "No government-issued identification",
    primary: "Ask the clinic what alternative documents it accepts for registration.",
    alternative: "Ask a case manager or reentry organization for help obtaining identification.",
  },
  {
    type: "Transportation", description: "Transportation difficulties",
    primary: "Ask whether an appropriate telephone or video appointment is available.",
    alternative: "Ask about transportation assistance through a care coordinator or community program.",
  },
  {
    type: "Other", description: "No primary care provider",
    primary: "Ask a community health center about establishing primary care.",
    alternative: "Ask a reentry navigator about other available primary care options.",
  },
  {
    type: "Medication access", description: "Difficulty obtaining medications",
    primary: "Contact a pharmacy or healthcare professional about medication access and continuity.",
    alternative: "Ask a community health center or care coordinator about available medication assistance.",
  },
];

function renderPlan(snapshot, demoBarriers = []) {
  return renderToStaticMarkup(createElement(CareRoutePlanList, { entries: readBarriers(snapshot, demoBarriers), patientId: "DEMO-001", barrierSnapshot: snapshot }));
}

const structuredBarriers = [
  { id: "insurance", type: "Insurance coverage", situation: "uninsured" },
  { id: "identification", type: "Documentation or identification", situation: "no-government-id" },
  { id: "transport", type: "Transportation", situation: "transportation-difficulty" },
  { id: "primary", type: "Primary care access", situation: "no-primary-care-provider" },
  { id: "medication", type: "Medication access", situation: "medication-access-difficulty" },
];

test("each supported barrier offers appropriate HTTPS resources independently of progress", () => {
  const expected = [
    ["HealthCare.gov Plans and Prices", "Medicaid and CHIP Coverage"],
    ["USAGov State Motor Vehicle Services", "USAGov Replace Lost Documents"],
    ["Medicaid Transportation Information", "211 Local Assistance"],
    ["HRSA Find a Health Center", "211 Local Assistance"],
    ["HRSA Find a Health Center", "Medicare Help with Drug Costs"],
  ];
  for (const [index, barrier] of structuredBarriers.entries()) {
    const options = getHealthcareResourceLinks(barrier);
    assert.deepEqual(options.map(({ name }) => name), expected[index]);
    assert.ok(options.every(({ href, zipHref }) => new URL(href).protocol === "https:" && !zipHref));
  }
  const html = renderPlan(JSON.stringify(structuredBarriers));
  assert.equal([...html.matchAll(/>Find Resources<span/g)].length, 5);
  assert.equal([...html.matchAll(/<select\b/g)].length, 5);
  assert.doesNotMatch(html, /href="https:\/\//);
});

test("neutral and ambiguous barriers do not offer resources while supported older records still do", () => {
  const [insurance] = structuredBarriers;
  for (const barrier of [
    { ...insurance, situation: "not-sure", description: "No health insurance" },
    { ...insurance, situation: "something-else", description: "No health insurance" },
    { ...insurance, situation: "no-government-id", description: "No health insurance" },
    { ...insurance, situation: undefined, description: "I have health insurance." },
    { ...insurance, situation: undefined, description: "My insurance card has not arrived." },
  ]) {
    assert.deepEqual(getHealthcareResourceLinks(barrier, "02108"), []);
    assert.doesNotMatch(renderPlan(JSON.stringify([barrier])), /Find Resources/);
  }
  assert.equal(getHealthcareResourceLinks({ ...insurance, situation: undefined, description: "I do not have health insurance." }).length, 2);
});

test("only the HRSA website can receive the accepted ZIP and no health or patient details enter URLs", (t) => {
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected external request"); });
  const barrier = { ...structuredBarriers[3], id: "patient-record-123", description: "Private medication and diagnosis" };
  const [general] = getHealthcareResourceLinks(barrier);
  const [withZip, other] = getHealthcareResourceLinks(barrier, "02108");
  assert.equal(withZip.href, general.href);
  assert.equal(withZip.zipHref, "https://findahealthcenter.hrsa.gov/?zip=02108");
  assert.equal(other.zipHref, undefined);
  for (const invalid of ["12.345,67.890", "02108&patientId=123", "02108-1234", ""]) {
    assert.equal(getHealthcareResourceLinks(barrier, invalid)[0].zipHref, undefined);
  }
  assert.equal(getHealthcareResourceLinks(structuredBarriers[0], "02108")[0].zipHref, undefined);
  assert.equal(network.mock.callCount(), 0);
});

test("all five supported categories offer a structured choice that produces their existing recommendations", () => {
  const snapshot = JSON.stringify(structuredBarriers);
  const saved = readBarriers(snapshot, []);
  assert.deepEqual(saved, structuredBarriers);
  const plan = buildHealthcareAccessPlan(saved);
  const html = renderPlan(snapshot);
  for (const [index, barrier] of saved.entries()) {
    const options = getBarrierSituations(barrier.type);
    assert.deepEqual(options.map(({ id }) => id), [barrier.situation, "not-sure", "something-else"]);
    assert.ok(html.includes(getBarrierSituation(barrier.type, barrier.situation).label));
    const { primary, alternative } = guidanceCases[index];
    assert.deepEqual(plan[index].guidance, { primary, alternative });
  }
  assert.deepEqual(getBarrierSituations("Financial difficulties"), []);
});

test("uncertain, other, mismatched, and malformed structured choices stay neutral even with legacy matching wording", () => {
  const pending = structuredBarriers.flatMap((barrier, index) => ["not-sure", "something-else", "unknown-future-value", 4].map((situation) => ({
    ...barrier, id: barrier.id + situation, situation, description: guidanceCases[index].description,
  })));
  pending.push({ id: "mismatch", type: "Transportation", situation: "uninsured", description: "Transportation difficulties" });
  const snapshot = JSON.stringify(pending);
  const saved = readBarriers(snapshot, []);
  assert.deepEqual(saved.map(({ id }) => id), pending.map(({ id }) => id));
  assert.equal(saved[3].situation, null);
  assert.ok(buildHealthcareAccessPlan(saved).every(({ guidance }) => guidance === undefined));
  assert.doesNotMatch(renderPlan(snapshot), /<select\b/);
});

test("editing a structured choice keeps its barrier ID and patient-specific progress, and deletion removes only that progress", () => {
  const [barrier] = structuredBarriers;
  const progressKey = accessProgressKey("DEMO-001", barrier.id);
  const otherPatient = accessProgressKey("DEMO-002", barrier.id);
  const otherBarrier = accessProgressKey("DEMO-001", structuredBarriers[1].id);
  const storage = new Map([
    [healthcareBarrierStorageKey("DEMO-001"), JSON.stringify([barrier])],
    [healthcareBarrierStorageKey("DEMO-002"), JSON.stringify([{ ...barrier, situation: "not-sure" }])],
    [progressKey, '{"status":"worked"}'], [otherPatient, '{"status":"did-not-work"}'], [otherBarrier, '{"status":"worked"}'],
  ]);
  const read = (patient) => readBarriers(storage.get(healthcareBarrierStorageKey(patient)), []);
  const [saved] = read("DEMO-001");
  storage.set(healthcareBarrierStorageKey("DEMO-001"), JSON.stringify([{ ...saved, situation: "not-sure", description: "Checking my coverage" }]));
  const [edited] = read("DEMO-001");
  assert.equal(edited.id, saved.id);
  assert.equal(readActionStatus(storage.get(accessProgressKey("DEMO-001", edited.id))), "worked");
  assert.equal(read("DEMO-002")[0].description, undefined);
  storage.set(healthcareBarrierStorageKey("DEMO-001"), "[]");
  removeAccessProgress({ removeItem: (key) => storage.delete(key) }, "DEMO-001", edited.id);
  assert.deepEqual(read("DEMO-001"), []);
  assert.equal(storage.has(progressKey), false);
  assert.equal(readActionStatus(storage.get(otherPatient)), "did-not-work");
  assert.equal(readActionStatus(storage.get(otherBarrier)), "worked");
});

test("duplicate checking distinguishes different choices and optional notes", () => {
  const barrier = { ...structuredBarriers[0], description: "Needs help" };
  assert.equal(isSameBarrier(barrier, { ...barrier, description: "  needs   HELP " }), true);
  assert.equal(isSameBarrier(barrier, { ...barrier, situation: "not-sure" }), false);
  assert.equal(isSameBarrier(barrier, { ...barrier, description: "A different note" }), false);
});

test("shows the primary by default and reveals the requested alternative after reported failure", () => {
  for (const [index, { type, description, primary, alternative }] of guidanceCases.entries()) {
    const barrier = { id: String(index), type, description };
    assert.deepEqual(buildHealthcareAccessPlan([barrier]), [{ barrier, guidance: { primary, alternative } }]);
    const html = renderPlan(JSON.stringify([barrier]));
    assert.ok(html.includes(primary));
    assert.ok(!html.includes(alternative));
    assert.match(html, /Suggested first step/);
    assert.match(html, /<option value="not-tried" selected="">Not tried/);
    const failed = renderToStaticMarkup(createElement(CareRouteActionStep, {
      guidance: { primary, alternative }, status: "did-not-work", barrierLabel: description,
    }));
    assert.ok(failed.includes(alternative));
    assert.ok(!failed.includes(primary));
    assert.match(failed, /Alternative step/);
  }
});

test("accepts clear recorded wording and uses only specific categories when a description is absent", () => {
  const variants = [
    { type: "Other", description: "I don’t have health insurance." },
    { type: "Other", description: "I don't have a government‑issued ID." },
    { type: "Transportation" },
    { type: "Other", description: "I don't have a primary care doctor." },
    { type: "Medication access" },
  ];
  for (const [i, variant] of variants.entries()) {
    const [entry] = buildHealthcareAccessPlan([{ id: String(i), ...variant }]);
    assert.equal(entry.guidance?.primary, guidanceCases[i].primary);
  }
});

test("does not interpret negations, uncertainty or keyword mentions as recorded barriers", () => {
  const descriptions = [
    ["Insurance coverage", "I have insurance."],
    ["Insurance coverage", "My insurance card has not arrived."],
    ["Other", "I used to have no health insurance, but I have coverage now."],
    ["Documentation or identification", "I have a government-issued ID."],
    ["Transportation", "I have reliable transportation."],
    ["Other", "Do I need a primary care provider?"],
    ["Other", "My sibling has no primary care provider."],
    ["Medication access", "I do not have difficulty obtaining medications."],
    ["Medication access", "I can get my medications."],
  ];
  for (const [index, [type, description]] of descriptions.entries()) {
    const [entry] = buildHealthcareAccessPlan([{ id: String(index), type, description }]);
    assert.equal(entry.guidance, undefined, description);
  }
});

test("preserves unsupported barriers and renders them neutrally alongside matched barriers", () => {
  const entries = [
    { id: "financial", type: "Financial difficulties", description: "Clinic bill is difficult to pay." },
    { id: "insurance", type: "Insurance coverage" },
    { id: "documentation", type: "Documentation or identification" },
    { id: "transport", type: "Transportation", description: "No reliable transportation" },
  ];
  const plan = buildHealthcareAccessPlan(entries);
  assert.deepEqual(plan.map(({ barrier }) => barrier), entries);
  assert.deepEqual(plan.slice(0, 3).map(({ guidance }) => guidance), [undefined, undefined, undefined]);
  const html = renderPlan(JSON.stringify(entries));
  assert.match(html, /Clinic bill is difficult to pay/);
  assert.equal([...html.matchAll(/No suggested step is available for this saved barrier/g)].length, 3);
  assert.equal([...html.matchAll(/Suggested first step/g)].length, 1);
  assert.equal([...html.matchAll(/<select\b/g)].length, 1);
});

test("acknowledges user-reported success and keeps the status control available", () => {
  const html = renderToStaticMarkup(createElement(CareRouteActionStep, {
    guidance: guidanceCases[0], status: "worked", barrierLabel: "Insurance coverage",
  }));
  assert.match(html, /You reported that the first step worked/);
  assert.match(html, /<option value="worked" selected="">This worked/);
  assert.doesNotMatch(html, /Suggested first step|Alternative step|appointment scheduled|services received/);
});

test("status controls identify their barrier and accept changes among the three supported outcomes", () => {
  const html = renderPlan(JSON.stringify([
    { id: "insurance", type: "Insurance coverage", description: "No health insurance" },
    { id: "transport", type: "Transportation", description: "No reliable transportation" },
  ]));
  assert.match(html, /<label[^>]*><span>How did the first step go<span class="sr-only"> for No health insurance<\/span>\?<\/span><select/);
  assert.match(html, /<label[^>]*><span>How did the first step go<span class="sr-only"> for No reliable transportation<\/span>\?<\/span><select/);

  const changes = [];
  const action = CareRouteActionStep({
    guidance: guidanceCases[0], status: "not-tried", barrierLabel: "Insurance coverage", onChange: (status) => changes.push(status),
  });
  const label = Children.toArray(action.props.children).find(({ type }) => type === "label");
  const select = Children.toArray(label.props.children).find(({ type }) => type === "select");
  for (const value of ["did-not-work", "worked", "not-tried", "resolved"]) {
    select.props.onChange({ currentTarget: { value } });
  }
  assert.deepEqual(changes, ["did-not-work", "worked", "not-tried"]);
});

test("restores per-patient and per-barrier progress and follows the ID through edits and reordering", () => {
  const patientId = "DEMO-001";
  const storage = new Map([
    [accessProgressKey(patientId, "insurance"), '{"status":"worked"}'],
    [accessProgressKey(patientId, "transport"), '{"status":"did-not-work"}'],
  ]);
  const status = (patient, id) => readActionStatus(storage.get(accessProgressKey(patient, id)) ?? null);
  const entries = readBarriers('[{"id":"transport","type":"Transportation"},{"id":"insurance","type":"Insurance coverage","description":"I have no insurance."}]', []);
  assert.deepEqual(entries.map(({ id }) => status(patientId, id)), ["did-not-work", "worked"]);
  assert.equal(status("DEMO-002", "insurance"), "not-tried");
  assert.equal(status(patientId, "other"), "not-tried");
  storage.set(accessProgressKey(patientId, "insurance"), '{"status":"not-tried"}');
  assert.equal(status(patientId, "insurance"), "not-tried");
  assert.equal(status(patientId, "transport"), "did-not-work");
});

test("clears only the deleted barrier's progress and defaults malformed records to Not tried", () => {
  for (const raw of [null, "{", "null", '"worked"', '{"status":true}', '{"status":"resolved"}']) {
    assert.equal(readActionStatus(raw), "not-tried");
  }
  const deleted = accessProgressKey("DEMO-001", "insurance");
  const kept = accessProgressKey("DEMO-001", "transport");
  const otherPatient = accessProgressKey("DEMO-002", "insurance");
  const storage = new Map([[deleted, '{"status":"worked"}'], [kept, '{"status":"did-not-work"}'], [otherPatient, '{"status":"worked"}']]);
  removeAccessProgress({ removeItem(key) { storage.delete(key); } }, "DEMO-001", "insurance");
  assert.deepEqual([...storage.keys()], [kept, otherPatient]);
});

test("uses the same patient-scoped snapshot as the barrier list and reflects dashboard edits", () => {
  const firstKey = healthcareBarrierStorageKey("DEMO-001");
  const secondKey = healthcareBarrierStorageKey("DEMO-002");
  const snapshots = new Map([
    [firstKey, '[{"id":"same-id","type":"Insurance coverage","description":"No health insurance"}]'],
    [secondKey, '[{"id":"same-id","type":"Other","description":"No primary care provider"}]'],
  ]);
  const view = (patient) => renderPlan(snapshots.get(healthcareBarrierStorageKey(patient)) ?? null);
  assert.ok(view("DEMO-001").includes(guidanceCases[0].primary));
  assert.doesNotMatch(view("DEMO-001"), /establishing primary care/);
  assert.ok(view("DEMO-002").includes(guidanceCases[3].primary));
  snapshots.set(firstKey, '[{"id":"same-id","type":"Insurance coverage","description":"I have insurance"}]');
  assert.match(view("DEMO-001"), /No suggested step is available/);
  assert.doesNotMatch(view("DEMO-001"), /sliding-fee options/);
  assert.ok(view("DEMO-002").includes(guidanceCases[3].primary));
});

test("shows an empty plan for an empty list or malformed storage without demo barriers", () => {
  assert.deepEqual(buildHealthcareAccessPlan([]), []);
  for (const snapshot of [null, "[]", "{", '[{"id":"bad","type":"Other","description":5}]']) {
    const html = renderPlan(snapshot);
    assert.match(html, /Add a healthcare barrier on the Dashboard to see suggested next steps/);
    assert.doesNotMatch(html, /Suggested first step|community health center/);
  }
  assert.ok(renderPlan("{", ["No primary care provider"]).includes(guidanceCases[3].primary));
  assert.doesNotMatch(renderPlan("[]", ["No primary care provider"]), /Suggested first step/);
});
