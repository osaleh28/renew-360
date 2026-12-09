import assert from "node:assert/strict";
import test from "node:test";
import type { AiExtractedMedicalItem, AiMedicalItemForReview } from "../../src/lib/ai-medical-extraction";
import { emptyAiAnalysisState, readAiAnalysisResponse, readAiAnalysisResult } from "./ai-analysis-state.ts";

const evidence = {
  category: "follow-up",
  sourceText: "Follow up with primary care in two weeks.",
  documentId: "fictional-note",
  pageNumber: 1,
  method: "AI-assisted",
  humanVerified: false,
  requiresHumanVerification: true,
} as const;
const accepted: AiExtractedMedicalItem = { ...evidence, text: "Follow up with primary care in two weeks" };
const review: AiMedicalItemForReview = {
  ...evidence, proposedValue: "Follow up with primary care", reason: "incomplete-interpretation",
};

test("initial, confirming, processing, and error states start with empty lists", () => {
  assert.deepEqual(emptyAiAnalysisState(), { status: "idle", items: [], needsReview: [] });
  for (const status of ["confirming", "processing", "error"] as const) {
    assert.deepEqual(emptyAiAnalysisState(status), { status, items: [], needsReview: [] });
  }
});

test("normalizes older API responses and older ready states with no review field", () => {
  const items = [accepted];
  const ready = { status: "ready", items, needsReview: [] };
  assert.deepEqual(readAiAnalysisResult({ items }), ready);
  assert.deepEqual(readAiAnalysisResult({ status: "ready", items }), ready);
});

test("handles empty findings and preserves legitimate review findings separately", async () => {
  assert.deepEqual(await readAiAnalysisResponse(Response.json({ items: [], needsReview: [] })), {
    status: "ready", items: [], needsReview: [],
  });
  for (const items of [[], [accepted]]) {
    const result = { items, needsReview: [review] };
    assert.deepEqual(await readAiAnalysisResponse(Response.json(result)), { status: "ready", ...result });
  }
});

test("malformed payloads produce an error instead of promoting or hiding review items", () => {
  for (const input of [null, [], {}, { needsReview: [review] }, { items: [review] },
    { items: [], needsReview: null }, { items: [], needsReview: review },
    { items: [], needsReview: [accepted] }, { items: [], needsReview: [review, { reason: "unknown" }] }]) {
    assert.deepEqual(readAiAnalysisResult(input), { status: "error", items: [], needsReview: [] });
  }
});

test("unsuccessful HTTP responses and invalid JSON produce empty error states", async () => {
  for (const response of [Response.json({ error: "ai_unavailable" }, { status: 502 }), new Response("broken JSON")]) {
    assert.deepEqual(await readAiAnalysisResponse(response), { status: "error", items: [], needsReview: [] });
  }
});

test("response findings and review items must belong to the requested document", async () => {
  const foreign = "other-fictional-note";
  for (const input of [
    { items: [accepted, { ...accepted, documentId: foreign }], needsReview: [review] },
    { items: [accepted], needsReview: [{ ...review, documentId: foreign }] },
  ]) {
    assert.deepEqual(await readAiAnalysisResponse(Response.json(input), evidence.documentId), emptyAiAnalysisState("error"));
  }
});
