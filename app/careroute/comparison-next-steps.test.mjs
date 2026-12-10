import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { extractMedicalInformation } from "../../src/lib/extract-medical-information.ts";
import { readDemoResetVersion, requestDemoDataReset } from "../components/demo-data-reset.ts";
import { getMedicationContinuityPlan } from "../medsafe/medication-continuity-plan.ts";
import { createMedicationIssuesSnapshot, medicationIssuesStorageKey } from "../medsafe/medication-issues.ts";
import { medicationSupplyStorageKey } from "../medsafe/medication-supply.ts";
import {
  comparisonFindingId, comparisonStorageKey, createComparisonSnapshot, readSavedComparison,
} from "../handoff-intelligence/comparison-snapshot.ts";
import { compareUnifiedDocuments } from "../handoff-intelligence/document-comparison-data.ts";
import {
  findingReviewId, findingReviewLabels, findingReviewsStorageKey, getFindingReviewStatus, isResolvedReview, readFindingReviewDetails, readFindingReviews,
} from "../handoff-intelligence/finding-review.ts";
import { saveFindingReview } from "../handoff-intelligence/use-finding-reviews.ts";
import {
  countFindingFollowUps, findingFollowUpLabels, findingFollowUpsStorageKey, getFindingFollowUpStatus, readFindingFollowUps,
} from "./finding-follow-up.ts";
import { saveFindingFollowUp } from "./use-finding-follow-ups.ts";

const componentFiles = [
  "./comparison-next-steps.tsx",
  "./medication-access-support.tsx", "./resource-location.tsx",
  "../handoff-intelligence/document-comparison.tsx", "../handoff-intelligence/comparison-evidence.tsx",
  "../handoff-intelligence/original-document-preview.tsx", "./finding-urgency.tsx",
  "../handoff-intelligence/reconciliation-panel.tsx",
].map((path) => new URL(path, import.meta.url).href);
const comparisonImports = {
  "next/link": "next/link.js",
  "@/src/lib/extract-medical-information": "../../src/lib/extract-medical-information.ts",
  "./comparison-evidence": "./comparison-evidence.tsx",
  "./comparison-snapshot": "./comparison-snapshot.ts",
  "./original-document-preview": "./original-document-preview.tsx",
  "./reconciliation-panel": "./reconciliation-panel.tsx",
  "./finding-priority": "./finding-priority.ts",
  "./finding-review": "./finding-review.ts",
  "../../src/types/patient": "../../src/types/patient.ts",
};
// Evidence excerpts mark the documented value; compare the excerpt text without the highlight markup.
const withoutHighlights = (html) => html.replace(/<\/?mark[^>]*>/g, "");
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(componentFiles.includes(context.parentURL) ? comparisonImports[specifier] ?? specifier : specifier, context);
  },
  load(url, context, nextLoad) {
    if (!componentFiles.includes(url)) return nextLoad(url, context);
    const { outputText: source } = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: "module", shortCircuit: true, source };
  },
});
const [
  { ComparisonNextStepsContent }, { MedicationAccessSupportList }, { DocumentComparison },
] = await Promise.all([0, 1, 3].map((index) => import(componentFiles[index])));
hook.deregister();

const identity = { patientId: "DEMO-001", comparisonId: "fictional-comparison", completedAt: 1000 };
const { patientId, comparisonId } = identity;
const leftText = [
  "Diagnoses: Asthma",
  "Medications:", "- Ramipril 5 mg daily", "- Metformin 500 mg daily",
  "Allergies: No Known Allergies",
  "Follow-Up Instructions: Call the clinic next week.",
].join("\n");
const rightText = [
  "Diagnoses: Asthma", "Medications: Ramipril 10 mg daily", "Allergies: Latex",
  "Follow-Up Instructions: Call the clinic next month.",
].join("\n");

function compare(left = leftText, right = rightText, rightPage = 7) {
  const documents = [
    { id: "left", name: "Fictional discharge.pdf", text: left, pageNumber: 2 },
    { id: "right", name: "Fictional follow-up.pdf", text: right, pageNumber: rightPage },
  ].map(({ id, name, text, pageNumber }) => {
    const sections = [{ text, pageNumber: pageNumber ?? undefined, method: "Selectable text" }];
    return { id, name, sections, items: extractMedicalInformation(id, sections) };
  });
  const result = compareUnifiedDocuments(documents, "left", "right");
  assert.ok(result);
  return result;
}

function renderNextSteps(comparison, reviews, followUps) {
  return withoutHighlights(renderToStaticMarkup(createElement(ComparisonNextStepsContent, { comparison, reviews, followUps })));
}

function mockBrowserStorage(t, entries) {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      confirm: () => true,
      localStorage: {
        get length() { return entries.size; },
        key: (index) => [...entries.keys()][index] ?? null,
        getItem: (key) => entries.get(key) ?? null,
        setItem: (key, value) => entries.set(key, value),
        removeItem: (key) => entries.delete(key),
      },
    }),
  });
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  });
}

test("the five supported classifications show the saved descriptions and neutral review questions", () => {
  const result = compare(leftText.replace("Diagnoses: Asthma", "Diagnoses:\n- Asthma\n- Hypertension"));
  const saved = createComparisonSnapshot(result, identity);
  const comparison = readSavedComparison(patientId, JSON.stringify(saved), null);
  assert.deepEqual(comparison.findings.map(({ category, type }) => [category, type]).sort(), [
    ["allergies", "direct-conflict"],
    ["conditions", "present-in-one"],
    ["follow-up", "different-value"],
    ["medications", "different-value"],
    ["medications", "present-in-one"],
  ]);
  const html = renderNextSteps(comparison);
  for (const question of [
    "Ask a pharmacist or healthcare professional to confirm your current medication instructions.",
    "Ask whether the medication was intentionally changed or simply not documented.",
    "Ask your healthcare professional to review the differences in your medical history.",
    "Ask a healthcare professional to verify and update your allergy information.",
    "Ask which follow-up instructions are current.",
  ]) assert.equal(html.split(question).length - 1, 1);
  assert.equal(html.match(/Human review required/g)?.length, 5);
  assert.match(html, /Documentation difference · Human review required/);
  assert.match(html, /Possible discrepancy · Human review required/);
  assert.match(html, /Conflicting documentation · Human review required/);
  for (const { description } of saved.findings) assert.ok(html.includes(description));
  assert.match(html, /Fictional discharge\.pdf<\/p><ul[^>]*><li><p[^>]*>Page 2<\/p><blockquote[^>]*>- Ramipril 5 mg daily<\/blockquote>/);
  assert.match(html, /Fictional follow-up\.pdf<\/p><ul[^>]*><li><p[^>]*>Page 7<\/p><blockquote[^>]*>Medications: Ramipril 10 mg daily<\/blockquote>/);
  assert.match(html, /No matching entry identified/);
  assert.equal(html.match(/<option value="not-followed-up" selected="">I haven&#x27;t followed up yet<\/option>/g)?.length, 5);
  for (const [status, label] of Object.entries(findingFollowUpLabels)) {
    assert.equal(html.split(label.replace(/'/g, "&#x27;")).length - 1, 5, status);
  }
  assert.doesNotMatch(html, /medication was stopped|clinically verified/i);
  assert.equal(html.match(/Why this matters/g)?.length, 5);
  assert.match(html, /5 differences found\. The most time-sensitive items are listed first\./);
  assert.match(html, /About how many days of [a-z]+ do you have left\?/);
});

test("shows each distinct saved excerpt next to its own page without changing evidence", () => {
  const saved = createComparisonSnapshot(compare(), identity);
  const source = saved.findings[0].sources[0];
  const first = source.citations[0];
  source.citations.push(first, { ...first, pageNumber: 3, sourceText: "Fictional supplemental excerpt" });
  source.incomplete = true;
  const before = JSON.stringify(saved);
  const html = renderNextSteps(saved);
  assert.equal(html.match(/<blockquote[^>]*>- Ramipril 5 mg daily<\/blockquote>/g)?.length, 1);
  assert.match(html, /Page 3<\/p><blockquote[^>]*>Fictional supplemental excerpt<\/blockquote>/);
  assert.match(html, /Some supporting evidence is unavailable/);
  assert.equal(JSON.stringify(saved), before);
});

test("missing category coverage, missing pages and mismatched evidence remain distinct", () => {
  const missingCategory = createComparisonSnapshot(compare("Medications: Ramipril 5 mg daily", "Allergies: Latex"), identity);
  assert.deepEqual(missingCategory.findings, []);

  const unknownPage = compare("Medications: Ramipril 5 mg daily", "Medications: Ramipril 10 mg daily", null);
  const saved = createComparisonSnapshot(unknownPage, identity);
  assert.match(renderNextSteps(saved), /Page number unavailable/);
  saved.findings[0].sources[1].citations[0].documentId = "wrong";
  assert.deepEqual(readSavedComparison(patientId, JSON.stringify(saved), null).findings, []);
});

test("the empty state offers Compare My Records, and comparison evidence links round-trip without patient data in the URL", () => {
  for (const comparison of [undefined, { ...identity, findings: [] }]) {
    const empty = renderNextSteps(comparison);
    assert.match(empty, /No follow-up items yet\. Compare two medical records to get started\./);
    assert.match(empty, /href="\/handoff-intelligence#document-comparison"[^>]*>Compare My Records/);
    assert.doesNotMatch(empty, /Patient-reported follow-up/);
  }
  const saved = createComparisonSnapshot(compare(), identity);
  const care = renderNextSteps(saved);
  const evidence = withoutHighlights(renderToStaticMarkup(createElement(DocumentComparison, {
    documents: [], selection: { firstId: "", secondId: "" }, savedComparison: saved,
    onCompare() {}, onSelectionChange() {},
  })));
  assert.match(evidence, /href="\/careroute#my-next-steps"[^>]*>What should I do next\?/);
  assert.match(evidence, /Latest Saved Comparison Results/);
  assert.match(evidence, /<blockquote[^>]*>- Ramipril 5 mg daily<\/blockquote>/);
  assert.equal([...evidence.matchAll(/<option value="not-reviewed" selected="">Not reviewed yet<\/option>/g)].length, saved.findings.length);
  assert.equal([...evidence.matchAll(/<option value="reviewed-documents">I reviewed the documents<\/option>/g)].length, saved.findings.length);
  assert.equal([...evidence.matchAll(/<option value="needs-help">I need help reviewing this<\/option>/g)].length, saved.findings.length);
  assert.match(evidence, /Professional review is still needed/);
  for (const [index] of saved.findings.entries()) {
    const target = comparisonFindingId(comparisonId, index);
    assert.ok(care.includes(`href="/handoff-intelligence#${target}"`));
    assert.ok(evidence.includes(`id="${target}"`));
  }
  assert.doesNotMatch(care, /href="[^"]*(?:\?|DEMO-001|ramipril)/i);
});

test("finding review IDs follow source evidence across round trips and changes in presentation order", () => {
  const saved = createComparisonSnapshot(compare(), identity);
  const roundTrip = readSavedComparison(patientId, JSON.stringify(saved), null);
  const expectedIds = saved.findings.map((finding) => findingReviewId(saved, finding));
  assert.equal(new Set(expectedIds).size, saved.findings.length);
  assert.deepEqual(roundTrip.findings.map((finding) => findingReviewId(roundTrip, finding)), expectedIds);

  const reordered = structuredClone(roundTrip);
  reordered.documents.reverse();
  reordered.findings.reverse();
  for (const finding of reordered.findings) {
    finding.sources.reverse();
    for (const source of finding.sources) {
      source.values.reverse();
      source.citations.reverse();
    }
  }
  assert.deepEqual(reordered.findings.map((finding) => findingReviewId(reordered, finding)), expectedIds.toReversed());

  const changed = structuredClone(saved.findings[0]);
  changed.sources[0].citations[0].pageNumber += 1;
  assert.notEqual(findingReviewId(saved, changed), expectedIds[0]);
});

test("review selections persist separately from evidence, isolate scopes and clear with demo data", (t) => {
  const network = t.mock.method(globalThis, "fetch", () => assert.fail("review status requested an external service"));
  const saved = createComparisonSnapshot(compare(), identity);
  const comparisonKey = comparisonStorageKey(patientId);
  const evidence = JSON.stringify(saved);
  const reviewKey = findingReviewsStorageKey(saved);
  const entries = new Map([[comparisonKey, evidence], ["other-app:setting", "keep"]]);
  mockBrowserStorage(t, entries);

  const resetVersion = readDemoResetVersion();
  const raw = () => entries.get(reviewKey) ?? null;
  const [firstId, secondId] = saved.findings.map((finding) => findingReviewId(saved, finding));
  const readStatus = (id) => getFindingReviewStatus(readFindingReviews(raw(), saved), id);
  assert.equal(readStatus(firstId), "not-reviewed");
  for (const status of Object.keys(findingReviewLabels)) {
    assert.equal(saveFindingReview(saved, firstId, status, raw(), resetVersion), "saved");
    assert.equal(readStatus(firstId), status);
  }
  assert.equal(saveFindingReview(saved, firstId, "confirmed-second", raw(), resetVersion, "Pharmacist at my clinic", 1_700_000_000_000), "saved");
  assert.deepEqual(readFindingReviewDetails(raw(), saved)[firstId], { note: "Pharmacist at my clinic", updatedAt: 1_700_000_000_000 });
  assert.equal(isResolvedReview(readStatus(firstId)), true);
  assert.equal(saveFindingReview(saved, firstId, "needs-help", raw(), resetVersion), "saved");
  assert.equal(readFindingReviewDetails(raw(), saved)[firstId].note, "Pharmacist at my clinic");
  assert.equal(isResolvedReview(readStatus(firstId)), false);
  assert.equal(saveFindingReview(saved, secondId, "reviewed-documents", raw(), resetVersion), "saved");
  assert.equal(readStatus(firstId), "needs-help");
  assert.equal(readStatus(secondId), "reviewed-documents");
  assert.equal(saveFindingReview(saved, firstId, "not-reviewed", null, resetVersion), "changed");
  assert.equal(readStatus(firstId), "needs-help");

  const reordered = { ...saved, findings: saved.findings.toReversed() };
  assert.equal(readStatus(findingReviewId(reordered, reordered.findings.at(-1))), "needs-help");
  const html = renderNextSteps(reordered, readFindingReviews(raw(), reordered));
  assert.match(html, /Human review required[\s\S]*I need help reviewing this/);
  assert.match(html, /I reviewed the documents/);
  assert.equal(entries.get(comparisonKey), evidence);
  assert.match(html, /Fictional discharge\.pdf<\/p><ul[^>]*><li><p[^>]*>Page 2/);

  for (const otherScope of [{ ...saved, patientId: "DEMO-002" }, { ...saved, comparisonId: "new-comparison" }]) {
    assert.notEqual(findingReviewsStorageKey(otherScope), reviewKey);
    assert.equal(getFindingReviewStatus(readFindingReviews(raw(), otherScope), firstId), "not-reviewed");
    assert.equal(getFindingReviewStatus(readFindingReviews(entries.get(findingReviewsStorageKey(otherScope)) ?? null, otherScope), firstId), "not-reviewed");
  }
  assert.deepEqual(readFindingReviews(JSON.stringify({
    version: 1, patientId, comparisonId, statuses: { [firstId]: "clinically-verified" },
  }), saved), {});
  assert.equal(requestDemoDataReset(), "cleared");
  assert.equal(raw(), null);
  assert.equal(readStatus(firstId), "not-reviewed");
  assert.equal(saveFindingReview(saved, firstId, "reviewed-documents", null, resetVersion), "changed");
  assert.equal(entries.get("other-app:setting"), "keep");
  assert.equal(network.mock.callCount(), 0);
});

test("patient-reported follow-up survives reload and stays separate from evidence and review status", (t) => {
  const network = t.mock.method(globalThis, "fetch", () => assert.fail("follow-up requested an external service"));
  const saved = createComparisonSnapshot(compare(), identity);
  const [firstId, secondId] = saved.findings.map((finding) => findingReviewId(saved, finding));
  const comparisonKey = comparisonStorageKey(patientId);
  const evidence = JSON.stringify(saved);
  const reviewKey = findingReviewsStorageKey(saved);
  const existingReview = JSON.stringify({
    version: 1, patientId, comparisonId, statuses: { [firstId]: "reviewed-documents" },
  });
  const otherData = '{"unrelated":true}';
  const otherKey = "renew360:unrelated-saved-data";
  const entries = new Map([[comparisonKey, evidence], [reviewKey, existingReview], [otherKey, otherData]]);
  mockBrowserStorage(t, entries);

  const resetVersion = readDemoResetVersion();
  const followUpKey = findingFollowUpsStorageKey(saved);
  const raw = () => entries.get(followUpKey) ?? null;
  const readStatus = (findingId, scope = saved) => getFindingFollowUpStatus(readFindingFollowUps(raw(), scope), findingId);
  assert.equal(readStatus(firstId), "not-followed-up");
  for (const status of Object.keys(findingFollowUpLabels)) {
    assert.equal(saveFindingFollowUp(saved, firstId, status, raw(), resetVersion), "saved");
    assert.equal(readStatus(firstId), status);
  }
  assert.equal(readStatus(secondId), "not-followed-up");
  assert.equal(saveFindingFollowUp(saved, secondId, "waiting", raw(), resetVersion), "saved");
  assert.equal(saveFindingFollowUp(saved, firstId, "contacted", null, resetVersion), "changed");
  assert.equal(readStatus(firstId), "answer-received");
  assert.equal(readStatus(secondId), "waiting");

  const reordered = { ...saved, findings: saved.findings.toReversed() };
  const html = renderNextSteps(reordered, readFindingReviews(existingReview, reordered), readFindingFollowUps(raw(), reordered));
  assert.match(html, /Human review required[\s\S]*I reviewed the documents[\s\S]*value="answer-received" selected="">I received an answer/);
  assert.match(html, /Fictional discharge\.pdf<\/p><ul[^>]*><li><p[^>]*>Page 2/);
  assert.equal(entries.get(comparisonKey), evidence);
  assert.equal(entries.get(reviewKey), existingReview);
  assert.equal(entries.get(otherKey), otherData);

  for (const scope of [{ ...saved, patientId: "DEMO-002" }, { ...saved, comparisonId: "another-comparison" }]) {
    assert.notEqual(findingFollowUpsStorageKey(scope), followUpKey);
    assert.equal(entries.has(findingFollowUpsStorageKey(scope)), false);
    assert.equal(readStatus(firstId, scope), "not-followed-up");
  }
  assert.deepEqual(readFindingFollowUps(JSON.stringify({
    version: 1, patientId, comparisonId, statuses: { [firstId]: "resolved", invalid: "waiting" },
  }), saved), {});
  assert.equal(requestDemoDataReset(), "cleared");
  assert.equal(raw(), null);
  assert.equal(readStatus(firstId), "not-followed-up");
  assert.equal(saveFindingFollowUp(saved, firstId, "waiting", null, resetVersion), "changed");
  assert.equal(network.mock.callCount(), 0);
});

test("Dashboard counts only findings in the latest comparison, once in their current follow-up category", () => {
  const comparison = createComparisonSnapshot(compare(), identity);
  const [contacted, waiting, answered] = comparison.findings.map((finding) => findingReviewId(comparison, finding));
  const followUps = { [contacted]: "contacted", [waiting]: "waiting", [answered]: "answer-received", "finding-1234567890abcdef": "waiting" };
  assert.deepEqual(countFindingFollowUps(comparison, followUps), {
    "not-followed-up": comparison.findings.length - 3,
    contacted: 1,
    waiting: 1,
    "answer-received": 1,
  });
  assert.deepEqual(countFindingFollowUps(comparison, {}), {
    "not-followed-up": comparison.findings.length, contacted: 0, waiting: 0, "answer-received": 0,
  });
});

test("older MedSafe excerpts appear once in My Next Steps while Medication Access Support retains supply", () => {
  const legacy = createMedicationIssuesSnapshot(compare(), identity);
  legacy.issues.push(structuredClone(legacy.issues[0]));
  const raw = JSON.stringify(legacy);
  const saved = readSavedComparison(patientId, null, raw);
  assert.equal(saved.findings.length, 1);
  assert.equal(renderNextSteps(saved).match(/Medication instructions differ · ramipril/g)?.length, 1);
  const actions = getMedicationContinuityPlan({ patientId, medications: ["Ramipril"] }, (key) =>
    key === medicationIssuesStorageKey(patientId) ? raw :
      key === medicationSupplyStorageKey(patientId, "demo-0") ? '{"quantity":"2","dailyUse":"1"}' : null);
  assert.ok(actions.some(({ source }) => source === "medical-record-discrepancy"));
  const html = renderToStaticMarkup(createElement(MedicationAccessSupportList, { concerns: actions, showRecordDifferences: false }));
  assert.match(html, /Medication supply/);
  assert.doesNotMatch(html, /Differences in medical records|Fictional discharge/);
});

test("save keys and read validation isolate patients, and Clear Demo Data removes both evidence snapshots", (t) => {
  const comparison = compare();
  const raw = JSON.stringify(createComparisonSnapshot(comparison, identity));
  const legacy = JSON.stringify(createMedicationIssuesSnapshot(comparison, identity));
  const other = "DEMO-002";
  assert.notEqual(comparisonStorageKey(patientId), comparisonStorageKey(other));
  assert.equal(readSavedComparison(other, raw, legacy), undefined);
  const entries = new Map([[comparisonStorageKey(patientId), raw], [medicationIssuesStorageKey(patientId), legacy]]);
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      confirm: () => true,
      localStorage: {
        get length() { return entries.size; },
        key: (index) => [...entries.keys()][index],
        setItem: (key, value) => entries.set(key, value),
        removeItem: (key) => entries.delete(key),
      },
    }),
  });
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  });
  assert.equal(requestDemoDataReset(), "cleared");
  const saved = readSavedComparison(patientId, entries.get(comparisonStorageKey(patientId)) ?? null,
    entries.get(medicationIssuesStorageKey(patientId)) ?? null);
  assert.match(renderNextSteps(saved), /No follow-up items yet\. Compare two medical records to get started\./);
});
