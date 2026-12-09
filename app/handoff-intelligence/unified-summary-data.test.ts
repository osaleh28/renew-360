import assert from "node:assert/strict";
import test from "node:test";
import type { AiExtractedMedicalItem, AiMedicalItemForReview } from "../../src/lib/ai-medical-extraction";
import { extractMedicalInformation } from "../../src/lib/extract-medical-information.ts";
import { emptyAiAnalysisState, readAiAnalysisResponse } from "./ai-analysis-state.ts";
import { getUnifiedDocumentSummary } from "./unified-summary-data.ts";

const firstId = "synthetic-first";
const secondId = "synthetic-second";
const firstRules = extractMedicalInformation(firstId, [
  { text: "Medical Conditions: Asthma", pageNumber: 1, method: "Selectable text" },
]);
const secondRules = extractMedicalInformation(secondId, [
  { text: "Medical Conditions: Migraine", pageNumber: 7, method: "Selectable text" },
]);
const accepted: AiExtractedMedicalItem = {
  category: "conditions",
  text: "asthma",
  sourceText: "The patient was diagnosed\nwith asthma.",
  pageNumber: 2,
  documentId: firstId,
  method: "AI-assisted",
  humanVerified: false,
  requiresHumanVerification: true,
};
const review: AiMedicalItemForReview = {
  category: "follow-up",
  proposedValue: "Follow up with primary care",
  sourceText: "Follow up with primary care in two weeks.",
  pageNumber: 3,
  documentId: firstId,
  method: "AI-assisted",
  humanVerified: false,
  requiresHumanVerification: true,
  reason: "incomplete-interpretation",
};

test("the summary has no findings when no document is selected", () => {
  assert.equal(getUnifiedDocumentSummary([], ""), undefined);
  const summary = getUnifiedDocumentSummary([{ id: firstId }], "");
  assert.equal(summary?.document.id, firstId);
  assert.equal(summary?.ranRules, false);
  assert.equal(summary?.aiStatus, "idle");
  assert.deepEqual(summary?.result.items, []);
});

test("rules remain in the display data while AI is pending, fails, or returns reviews only", async () => {
  const cases = [
    { analysis: undefined, status: "idle", needsReview: [] },
    { analysis: emptyAiAnalysisState("processing"), status: "processing", needsReview: [] },
    { analysis: emptyAiAnalysisState("error"), status: "error", needsReview: [] },
    { analysis: await readAiAnalysisResponse(Response.json({ items: [], needsReview: [] }), firstId),
      status: "empty", needsReview: [] },
    { analysis: await readAiAnalysisResponse(Response.json({ items: [], needsReview: [review] }), firstId),
      status: "empty", needsReview: [review] },
  ];

  for (const { analysis, status, needsReview } of cases) {
    const summary = getUnifiedDocumentSummary([{ id: firstId, items: firstRules, aiAnalysis: analysis }], firstId);
    assert.equal(summary?.ranRules, true);
    assert.equal(summary?.aiStatus, status);
    assert.deepEqual(summary?.result.items.map(({ text, method }) => [text, method]), [["Asthma", "rule-based"]]);
    assert.deepEqual(summary?.result.needsReview, needsReview);
  }
});

test("validated results combine with rules for the selected document and retain both exact citations", async () => {
  const analysis = await readAiAnalysisResponse(Response.json({ items: [accepted], needsReview: [review] }), firstId);
  const summary = getUnifiedDocumentSummary([{ id: firstId, items: firstRules, aiAnalysis: analysis }], firstId);
  assert.equal(summary?.aiStatus, "ready");
  assert.equal(summary?.result.items.length, 1);
  const finding = summary?.result.items[0];
  assert.equal(finding?.method, "both");
  assert.equal(finding?.requiresHumanVerification, true);
  assert.deepEqual(finding?.evidence.map(({ pageNumber, sourceText, method }) => [pageNumber, sourceText, method]), [
    [1, firstRules[0].sourceText, "PDF text"],
    [2, accepted.sourceText, "AI-assisted"],
  ]);
  assert.deepEqual(summary?.result.needsReview, [review]);

  const aiOnly = getUnifiedDocumentSummary([{ id: firstId, aiAnalysis: analysis }], firstId);
  assert.equal(aiOnly?.ranRules, false);
  assert.equal(aiOnly?.result.items[0].method, "AI");
});

test("missing or blank AI quotations cannot become unified findings or displace rule evidence", async () => {
  for (const sourceText of [undefined, "", " \n\t "]) {
    const malformed = { ...accepted, sourceText };
    const response = await readAiAnalysisResponse(Response.json({ items: [malformed], needsReview: [] }), firstId);
    assert.equal(response.status, "error");
    const saved = { status: "ready", items: [{ ...accepted, sourceText: sourceText ?? "" }], needsReview: [] } as const;
    const summary = getUnifiedDocumentSummary([{ id: firstId, items: firstRules, aiAnalysis: saved }], firstId);
    assert.equal(summary?.aiStatus, "error");
    assert.deepEqual(summary?.result.items.map(({ method, evidence }) => [method, evidence[0].sourceText]),
      [["rule-based", firstRules[0].sourceText]]);
  }
});

test("switching documents skips foreign items and a late result stays with its original document", async () => {
  const first = { id: firstId, items: firstRules, aiAnalysis: emptyAiAnalysisState("processing") };
  const second = { id: secondId, items: [...secondRules, ...firstRules] };
  const selection = getUnifiedDocumentSummary([first, second], secondId);
  assert.equal(selection?.document.id, secondId);
  assert.deepEqual(selection?.result.items.map(({ text, documentId }) => [text, documentId]), [["Migraine", secondId]]);

  const lateAnalysis = await readAiAnalysisResponse(Response.json({ items: [accepted], needsReview: [review] }), firstId);
  const completedFirst = { ...first, aiAnalysis: lateAnalysis };
  const afterResponse = getUnifiedDocumentSummary([completedFirst, second], secondId);
  assert.deepEqual(afterResponse, selection);
  assert.equal(getUnifiedDocumentSummary([completedFirst, second], firstId)?.result.items[0].method, "both");
  assert.deepEqual(getUnifiedDocumentSummary([second], firstId), selection);

  const wrongDocument = getUnifiedDocumentSummary([{ ...second, aiAnalysis: lateAnalysis }], secondId);
  assert.deepEqual(wrongDocument?.result, selection?.result);
  assert.deepEqual(wrongDocument?.aiAccepted, []);
});
