import assert from "node:assert/strict";
import test from "node:test";
import { validateAiMedicalItem } from "../../src/lib/ai-medical-extraction.ts";
import type { ExtractedMedicalItem } from "../../src/lib/extract-medical-information";
import { emptyAiAnalysisState, readAiAnalysisResponse } from "./ai-analysis-state.ts";
import { analyzeMedicalDocument, confirmAiEnhancement } from "./document-analysis.ts";
import { compareUnifiedDocuments, getComparisonCitations } from "./document-comparison-data.ts";
import type { DocumentTextSection } from "./document-reading";

const page = (pageNumber: number, text: string): DocumentTextSection => ({ pageNumber, text, method: "Selectable text" });
const flags = { method: "AI-assisted", humanVerified: false, requiresHumanVerification: true } as const;

async function analyze(id: string, sections: readonly DocumentTextSection[]) {
  const document = { id, name: id + ".pdf", sections, items: [] as ExtractedMedicalItem[] };
  await analyzeMedicalDocument(id, async () => sections, (items, sourceSections) => {
    document.items = items;
    document.sections = sourceSections;
  });
  return document;
}

function candidate(documentId: string, pageNumber: number, sourceText: string, text: string) {
  return { category: "medications", documentId, pageNumber, sourceText, text, ...flags } as const;
}

async function compareMedicationLines(first: string, second: string) {
  const left = await analyze("synthetic-left", [page(2, "Medications: " + first)]);
  const right = await analyze("synthetic-right", [page(7, "Medications: " + second)]);
  const result = compareUnifiedDocuments([left, right], left.id, right.id);
  assert.ok(result);
  return result;
}

for (const [first, second] of [
  ["5 mg BID", "5 mg twice daily"],
  ["5 mg, (b.I.d.)", "5 mg two times a day"],
  ["5 mg TID", "5 mg three times daily"],
  ["5 mg TID", "5 mg three times a day"],
  ["5 mg QID", "5 mg four times daily"],
  ["5 mg QID", "5 mg four times a day"],
  ["5 mg q.d.", "5 mg once daily"],
  ["5 mg QD", "5 mg daily"],
  ["5 mg QHS", "5 mg nightly"],
  ["5 mg PO (Q.H.S.)", "5 mg at bedtime"],
  ["5 mg q12h", "5 mg every 12 hours"],
  ["BID", "twice daily"],
  ["PO BID", "twice daily"],
]) {
  test(`compares equivalent medication instructions ${first} and ${second}`, async () => {
    const result = await compareMedicationLines("Ramipril " + first, "Ramipril " + second);
    assert.deepEqual(result.findings, []);
    assert.deepEqual(result.oneSidedObservations, []);
    assert.ok(result.coverage.every(({ uncertain, unavailable }) =>
      !uncertain.includes("medications") && !unavailable.includes("medications")));
  });
}

for (const [first, second] of [
  ["BID", "TID"],
  ["BID", "every 12 hours"],
  ["BID as needed", "BID"],
]) {
  test(`preserves the documented frequency difference between ${first} and ${second}`, async () => {
    const values = [`Ramipril 5 mg ${first}`, `Ramipril 5 mg ${second}`];
    const result = await compareMedicationLines(values[0], values[1]);
    assert.equal(result.findings.length, 1);
    const [finding] = result.findings;
    assert.equal(finding.category, "medications");
    assert.equal(finding.type, "different-value");
    assert.match(finding.description, /different frequency/);
    for (const [index, evidence] of [finding.document1, finding.document2].entries()) {
      const record = result.documents[index];
      assert.equal(record.comparisonDocument.name, index ? "synthetic-right.pdf" : "synthetic-left.pdf");
      assert.equal(evidence.items[0].text, values[index]);
      assert.equal(evidence.items[0].requiresHumanVerification, true);
      const { citations, incomplete } = getComparisonCitations(record, evidence);
      assert.equal(incomplete, false);
      assert.deepEqual(citations.map(({ pageNumber, sourceText }) => [pageNumber, sourceText]),
        [[index ? 7 : 2, "Medications: " + values[index]]]);
    }
  });
}

for (const wording of ["", " QOD", " BIW", " BID or TID", " BID for 7 days then daily", " daily dose listed elsewhere", " not daily"]) {
  test(`leaves frequency unknown for ${wording.trim() || "an omitted frequency"}`, async () => {
    const result = await compareMedicationLines("Ramipril 5 mg" + wording, "Ramipril 5 mg BID");
    assert.deepEqual(result.findings, []);
    assert.deepEqual(result.oneSidedObservations, []);
    assert.ok(result.coverage.some(({ uncertain }) => uncertain.includes("medications")));
  });
}

test("keeps daily in a medication name separate from its documented frequency", async () => {
  const result = await compareMedicationLines("Fictional Daily Tablet 5 mg", "Fictional Daily Tablet 5 mg QD");
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.oneSidedObservations, []);
  assert.ok(result.coverage.every(({ uncertain }) => uncertain.includes("medications")));
});

for (const wording of ["Not taking Ramipril 5 mg BID", "Previously Ramipril 5 mg BID", "Ramipril 5 mg BID discontinued", "History of Ramipril 5 mg BID"]) {
  test(`does not compare ${wording} as current medication instructions`, async () => {
    const result = await compareMedicationLines(wording, "Ramipril 5 mg TID");
    assert.deepEqual(result.findings, []);
    assert.ok(result.coverage[0].unavailable.includes("medications"));
    assert.ok(result.oneSidedObservations.every(({ document1 }) => document1.items.length === 0));
  });
}

test("does not assume that a separate schedule line belongs to the preceding medication", async () => {
  const result = await compareMedicationLines("Ramipril 5 mg\nBID", "Ramipril 5 mg TID");
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.oneSidedObservations, []);
  assert.ok(result.coverage[0].uncertain.includes("medications"));
});

test("compares local and AI-only medications with both document IDs and all exact source citations", async () => {
  const leftQuote = "The patient takes ramipril 5 mg daily.";
  const rightQuote = "The patient takes ramipril 10 mg daily.";
  const left = await analyze("synthetic-left", [page(1, "Medications: ramipril 5 mg daily"), page(3, leftQuote)]);
  const right = await analyze("synthetic-right", [page(7, rightQuote)]);

  const leftAi = validateAiMedicalItem(candidate(left.id, 3, leftQuote, "ramipril 5 mg daily"),
    { documentId: left.id, sections: left.sections });
  const rightAi = validateAiMedicalItem(candidate(right.id, 7, rightQuote, "ramipril 10 mg daily"),
    { documentId: right.id, sections: right.sections });
  assert.ok(leftAi.valid && rightAi.valid);
  assert.deepEqual(right.items, []);
  const sources = [
    { ...left, aiAnalysis: await readAiAnalysisResponse(Response.json({ items: [leftAi.item] }), left.id) },
    { ...right, aiAnalysis: await readAiAnalysisResponse(Response.json({ items: [rightAi.item] }), right.id) },
  ];
  const result = compareUnifiedDocuments(sources, left.id, right.id);
  assert.ok(result);
  assert.equal(result.findings.length, 1);
  const [finding] = result.findings;
  assert.equal(finding.type, "different-value");
  assert.equal(finding.category, "medications");
  assert.deepEqual([finding.document1, finding.document2].map(({ documentId, items }) =>
    [documentId, items.map(({ text, pageNumber, requiresHumanVerification }) => [text, pageNumber, requiresHumanVerification])]), [
    [left.id, [["ramipril 5 mg daily", 1, true]]],
    [right.id, [["ramipril 10 mg daily", 7, true]]],
  ]);
  assert.equal(result.documents[0].comparisonDocument.items[0].extractionMethod, "both");
  assert.equal(result.documents[1].comparisonDocument.items[0].extractionMethod, "AI");
  assert.ok(result.documents.every(({ comparisonDocument }) => comparisonDocument.items.every(({ humanVerified }) => !humanVerified)));
  assert.deepEqual(getComparisonCitations(result.documents[0], finding.document1).citations.map(({ documentId, pageNumber, sourceText }) =>
    [documentId, pageNumber, sourceText]), [[left.id, 1, left.items[0].sourceText], [left.id, 3, leftQuote]]);
  assert.deepEqual(getComparisonCitations(result.documents[1], finding.document2).citations.map(({ documentId, pageNumber, sourceText }) =>
    [documentId, pageNumber, sourceText]), [[right.id, 7, rightQuote]]);
  assert.equal(getComparisonCitations(result.documents[0], finding.document2).incomplete, true);
});

test("retains suspected diagnoses, discontinued medications and review-only findings outside comparison", async () => {
  const left = await analyze("first", [page(2, "Medical Conditions: Likely asthma\nMedications: ramipril 5 mg daily")]);
  const right = await analyze("second", [page(8, "Medical Conditions: Asthma\nMedications: ramipril 10 mg daily")]);
  const review = {
    category: "medications", proposedValue: "ramipril 20 mg daily", sourceText: "Medications: ramipril 5 mg daily",
    documentId: left.id, pageNumber: 2, reason: "uncertain-interpretation", ...flags,
  } as const;
  const result = compareUnifiedDocuments([
    {
      ...left,
      items: left.items.map((item) => item.category === "medications" ? { ...item, medicationStatus: "discontinued" as const } : item),
      aiAnalysis: await readAiAnalysisResponse(Response.json({ items: [], needsReview: [review] }), left.id),
    },
    right,
  ], left.id, right.id);
  assert.ok(result);
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.documents[0].comparisonDocument.items, []);
  assert.deepEqual(result.documents[0].needsReview, [review]);
  assert.deepEqual(result.documents[0].provenance.map(({ finding, withheldReason }) => [finding.text, withheldReason]), [
    ["Likely asthma", "source-needs-review"], ["ramipril 5 mg daily", "discontinued-medication"],
  ]);
  assert.equal(result.documents[0].provenance[1].finding.medicationStatus, "discontinued");
  assert.ok(result.coverage[0].unavailable.includes("medications"));
});

test("handles unanalyzed selections, AI failure, missing categories and no comparable evidence", async () => {
  const left = await analyze("first", [page(1, "Medications: ramipril 5 mg daily")]);
  const right = await analyze("second", [page(3, "Allergies: Latex")]);
  assert.equal(compareUnifiedDocuments([left], left.id, right.id), undefined);
  assert.equal(compareUnifiedDocuments([left, { id: right.id, name: right.name }], left.id, right.id), undefined);
  assert.equal(compareUnifiedDocuments([left, right], left.id, left.id), undefined);
  const result = compareUnifiedDocuments([{ ...left, aiAnalysis: emptyAiAnalysisState("error") }, right], left.id, right.id);
  assert.ok(result);
  assert.deepEqual(result.findings, []);
  assert.equal(result.documents[0].aiStatus, "error");
  assert.equal(result.documents[0].comparisonDocument.items[0].text, "ramipril 5 mg daily");
  assert.ok(result.coverage[0].unavailable.includes("allergies"));
  assert.ok(result.coverage[1].unavailable.includes("medications"));
});

test("retains conflicting doses within a document for review without choosing a winner", async () => {
  const alternate = "The patient takes ramipril 10 mg daily.";
  const first = await analyze("first", [page(1, "Medications: ramipril 5 mg daily"), page(2, alternate)]);
  const second = await analyze("second", [page(4, "Medications: ramipril 10 mg daily")]);
  const aiAnalysis = await readAiAnalysisResponse(Response.json({
    items: [candidate(first.id, 2, alternate, "ramipril 10 mg daily")],
  }), first.id);
  const result = compareUnifiedDocuments([{ ...first, aiAnalysis }, second], first.id, second.id);
  assert.ok(result);
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.documents[0].medicationDoseConflicts[0].map(({ text }) => text),
    ["ramipril 5 mg daily", "ramipril 10 mg daily"]);
  assert.ok(result.coverage[0].uncertain.includes("medications"));
});

test("flags findings with incomplete source evidence without manufacturing a difference", async () => {
  const left = await analyze("local", [page(1, "Medications: ramipril 5 mg daily")]);
  const right = await analyze("ai", [page(4, "The patient takes ramipril 10 mg daily.")]);
  const result = compareUnifiedDocuments([
    left,
    { ...right, sections: undefined, aiAnalysis: await readAiAnalysisResponse(Response.json({
      items: [candidate(right.id, 4, right.sections[0].text, "ramipril 10 mg daily")],
    }), right.id) },
  ], left.id, right.id);
  assert.ok(result);
  assert.deepEqual(result.findings, []);
  assert.equal(result.documents[1].provenance[0].withheldReason, "source-location-unavailable");
  assert.equal(result.documents[1].provenance[0].finding.evidence[0].sourceText, right.sections[0].text);
});

test("changing pairs during pending AI leaves the submitted comparisons isolated until explicitly rerun", async (t) => {
  const first = await analyze("first", [page(1, "Medications: ramipril 5 mg daily")]);
  const second = await analyze("second", [page(2, "The patient takes ramipril 10 mg daily.")]);
  const third = await analyze("third", [page(9, "Medications: ramipril 20 mg daily")]);
  const reply = Promise.withResolvers<Response>();
  const fetch = t.mock.method(globalThis, "fetch", () => reply.promise);
  const document = { ...second, aiAnalysis: emptyAiAnalysisState("confirming") };
  const pending = confirmAiEnhancement({
    documentId: second.id, sections: second.sections, status: document.aiAnalysis.status,
    signal: new AbortController().signal, onAnalysisChange: (analysis) => { document.aiAnalysis = analysis; },
  });

  const documents = [first, document, third];
  const before = compareUnifiedDocuments(documents, first.id, second.id);
  assert.ok(before);
  assert.equal(before.documents[1].aiStatus, "processing");
  assert.deepEqual(before.findings, []);
  const otherPair = compareUnifiedDocuments(documents, first.id, third.id);
  assert.ok(otherPair);
  assert.equal(otherPair.findings[0].document2.documentId, third.id);

  reply.resolve(Response.json({ items: [candidate(second.id, 2, second.sections[0].text, "ramipril 10 mg daily")] }));
  await pending;
  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(before.findings, []);
  assert.deepEqual(compareUnifiedDocuments(documents, first.id, third.id), otherPair);
  const rerun = compareUnifiedDocuments(documents, first.id, second.id);
  assert.ok(rerun);
  assert.equal(rerun.findings[0].document2.items[0].text, "ramipril 10 mg daily");
});
