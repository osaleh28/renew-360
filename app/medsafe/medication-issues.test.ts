import assert from "node:assert/strict";
import test from "node:test";
import { validateAiMedicalItem } from "../../src/lib/ai-medical-extraction.ts";
import { extractMedicalInformation } from "../../src/lib/extract-medical-information.ts";
import { compareUnifiedDocuments } from "../handoff-intelligence/document-comparison-data.ts";
import type { DocumentTextSection } from "../handoff-intelligence/document-reading";
import {
  createMedicationIssuesSnapshot, discardMedicationIssuesForDocument, medicationIssuesStorageKey,
  readMedicationIssues, saveMedicationIssues,
} from "./medication-issues.ts";

const identity = { patientId: "DEMO-001", comparisonId: "comparison-one", completedAt: 1000 };
const firstQuote = "Medications: Ramipril 5 mg daily";
const secondQuote = "Medications: Ramipril 10 mg daily";
const additionalQuote = "The patient takes Ramipril 5 mg daily.";
const page = (pageNumber: number, text: string): DocumentTextSection => ({ pageNumber, text, method: "Selectable text" });

function compare() {
  const firstSections = [page(2, `${firstQuote}\nFollow-Up Instructions: Call the clinic next week.`), page(4, additionalQuote)];
  const secondSections = [page(7, `${secondQuote}\nFollow-Up Instructions: Call the clinic next month.`)];
  const ai = validateAiMedicalItem({
    documentId: "first", pageNumber: 4, category: "medications", sourceText: additionalQuote,
    text: "Ramipril 5 mg daily", method: "AI-assisted", humanVerified: false, requiresHumanVerification: true,
  }, { documentId: "first", sections: firstSections });
  assert.ok(ai.valid);
  const comparison = compareUnifiedDocuments([
    {
      id: "first", name: "First fictional record.pdf", sections: firstSections,
      items: extractMedicalInformation("first", firstSections),
      aiAnalysis: { status: "ready", items: [ai.item], needsReview: [] },
    },
    {
      id: "second", name: "Second fictional record.pdf", sections: secondSections,
      items: extractMedicalInformation("second", secondSections),
    },
  ], "first", "second");
  assert.ok(comparison);
  return comparison;
}

function memoryStorage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
    removeItem: (key: string) => { entries.delete(key); },
  };
}

test("transfers only supported medications from a completed comparison and keeps exact attributions", () => {
  const comparison = compare();
  assert.deepEqual(comparison.findings.map(({ category }) => category), ["medications", "follow-up"]);
  const snapshot = createMedicationIssuesSnapshot(comparison, identity);
  const store = memoryStorage();
  saveMedicationIssues(store, snapshot);
  const saved = readMedicationIssues(store.getItem(medicationIssuesStorageKey(identity.patientId)), identity.patientId);
  assert.ok(saved);
  assert.equal(saved.comparisonId, identity.comparisonId);
  assert.deepEqual(saved.documents, [
    { id: "first", name: "First fictional record.pdf" },
    { id: "second", name: "Second fictional record.pdf" },
  ]);
  assert.equal(saved.issues.length, 1);
  const [issue] = saved.issues;
  assert.equal(issue.medicationName, "ramipril");
  assert.equal(issue.requiresHumanVerification, true);
  assert.deepEqual(issue.sources.map(({ documentId, values }) => [documentId, values]), [
    ["first", [{ text: "Ramipril 5 mg daily", pageNumber: 2 }]],
    ["second", [{ text: "Ramipril 10 mg daily", pageNumber: 7 }]],
  ]);
  assert.deepEqual(issue.sources[0].citations, [
    { sourceText: firstQuote, pageNumber: 2, method: "PDF text" },
    { sourceText: additionalQuote, pageNumber: 4, method: "AI-assisted" },
  ]);
  assert.deepEqual(issue.sources[1].citations, [{ sourceText: secondQuote, pageNumber: 7, method: "PDF text" }]);
  assert.equal(issue.sources[0].needsSourceReview, true);
  assert.doesNotMatch(JSON.stringify(saved), /Call the clinic|sourceStart|sections/);
});

test("omits issues which no longer have evidence on both sides", () => {
  const comparison = compare();
  const [left, right] = comparison.documents;
  const incomplete = { ...comparison, documents: [left, { ...right, provenance: [] }] as const };
  assert.deepEqual(createMedicationIssuesSnapshot(incomplete, identity).issues, []);
});

test("isolates the demo patient and leaves medication, supply and checklist entries unchanged without requests", (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected request"); });
  const store = memoryStorage();
  const protectedEntries = [
    ["renew360:medications:DEMO-001", '[{"id":"m1","name":"Fictional medication"}]'],
    ['renew360:medsafe-supply:["DEMO-001","m1"]', '{"quantity":"10","dailyUse":"2"}'],
    ['renew360:medsafe-verification:["DEMO-001","m1"]', '{"completed":["contact"]}'],
  ];
  for (const [key, value] of protectedEntries) store.setItem(key, value);
  saveMedicationIssues(store, createMedicationIssuesSnapshot(compare(), identity));
  const raw = store.getItem(medicationIssuesStorageKey(identity.patientId));
  assert.equal(readMedicationIssues(raw, "DEMO-002"), undefined);
  assert.equal(store.getItem(medicationIssuesStorageKey("DEMO-002")), null);
  for (const [key, value] of protectedEntries) assert.equal(store.getItem(key), value);
  assert.equal(fetch.mock.callCount(), 0);
});

test("a new completed comparison replaces the previous issues, including an empty result", () => {
  const store = memoryStorage();
  const key = medicationIssuesStorageKey(identity.patientId);
  const comparison = compare();
  const older = createMedicationIssuesSnapshot(comparison, identity);
  const newer = createMedicationIssuesSnapshot({ ...comparison, findings: [] }, {
    ...identity, comparisonId: "comparison-two", completedAt: 2000,
  });
  saveMedicationIssues(store, older);
  saveMedicationIssues(store, newer);
  saveMedicationIssues(store, older);
  assert.deepEqual(readMedicationIssues(store.getItem(key), identity.patientId), newer);
});

test("keeps archived excerpts without upload state and clears them only when a matching source is removed", () => {
  const store = memoryStorage();
  const key = medicationIssuesStorageKey(identity.patientId);
  const snapshot = createMedicationIssuesSnapshot(compare(), identity);
  saveMedicationIssues(store, snapshot);
  discardMedicationIssuesForDocument(store, identity.patientId, "unrelated-upload");
  discardMedicationIssuesForDocument(store, "DEMO-002", "first");
  assert.equal(readMedicationIssues(store.getItem(key), identity.patientId)?.comparisonId, identity.comparisonId);
  discardMedicationIssuesForDocument(store, identity.patientId, "first");
  assert.equal(readMedicationIssues(store.getItem(key), identity.patientId), undefined);
});

test("rejects malformed snapshots, wrong document attribution, and invalid quotations or pages", () => {
  const snapshot = createMedicationIssuesSnapshot(compare(), identity);
  const [issue] = snapshot.issues;
  const [first, second] = issue.sources;
  for (const raw of [null, "null", "{", "[]", JSON.stringify({ ...snapshot, documents: [snapshot.documents[0]] })]) {
    assert.equal(readMedicationIssues(raw, identity.patientId), undefined);
  }
  for (const altered of [
    { ...issue, category: "conditions" },
    { ...issue, requiresHumanVerification: false },
    { ...issue, sources: [{ ...first, documentId: "foreign" }, second] },
    { ...issue, sources: [{ ...first, citations: [{ ...first.citations[0], pageNumber: -1 }] }, second] },
    { ...issue, sources: [{ ...first, citations: [{ ...first.citations[0], sourceText: " " }] }, second] },
  ]) {
    assert.equal(readMedicationIssues(JSON.stringify({ ...snapshot, issues: [altered] }), identity.patientId), undefined);
  }
});
