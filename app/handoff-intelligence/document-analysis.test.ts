import assert from "node:assert/strict";
import test from "node:test";
import type { AiMedicalExtractionResult } from "../../src/lib/ai-medical-extraction";
import type { ExtractedMedicalItem } from "../../src/lib/extract-medical-information";
import { emptyAiAnalysisState, type AiAnalysisState } from "./ai-analysis-state.ts";
import { analyzeMedicalDocument, confirmAiEnhancement } from "./document-analysis.ts";
import type { DocumentTextSection } from "./document-reading";
import { getUnifiedDocumentSummary } from "./unified-summary-data.ts";

const documentId = "fictional-note";
const quote = "The patient was diagnosed\nwith asthma.";
const sections: DocumentTextSection[] = [
  { pageNumber: 1, text: "Medical Conditions: Asthma\nAllergies: Latex", method: "Selectable text" },
  { pageNumber: 2, text: quote, method: "Selectable text" },
];
const verification = { method: "AI-assisted", humanVerified: false, requiresHumanVerification: true } as const;
const validated: AiMedicalExtractionResult = {
  items: [{ category: "conditions", text: "asthma", documentId, pageNumber: 2, sourceText: quote, ...verification }],
  needsReview: [{
    category: "allergies", proposedValue: "Latex allergy", reason: "uncertain-interpretation",
    documentId, pageNumber: 1, sourceText: "Allergies: Latex", ...verification,
  }],
};

function createDocument() {
  const document: { id: string; items?: ExtractedMedicalItem[]; aiAnalysis: AiAnalysisState } = {
    id: documentId, aiAnalysis: emptyAiAnalysisState(),
  };
  const analyze = (read: () => Promise<readonly DocumentTextSection[] | undefined> = async () => sections) =>
    analyzeMedicalDocument(document.id, read, (items) => { document.items = items; });
  const confirm = (signal = new AbortController().signal) => confirmAiEnhancement({
    documentId, sections, signal, status: document.aiAnalysis.status,
    onAnalysisChange: (analysis) => { document.aiAnalysis = analysis; },
  });
  const summary = () => getUnifiedDocumentSummary([document], documentId);
  return { document, analyze, confirm, summary };
}

test("one local action reads and analyzes the document without a network request", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected request"); });
  const { analyze, summary } = createDocument();
  const read = t.mock.fn(async () => sections);
  assert.equal(summary()?.ranRules, false);
  await analyze(read);
  assert.equal(read.mock.callCount(), 1);
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(summary()?.result.items.map(({ text, method }) => [text, method]),
    [["Asthma", "rule-based"], ["Latex", "rule-based"]]);
});

test("opening and declining AI confirmation keep local findings and send nothing", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected request"); });
  const { document, analyze, confirm, summary } = createDocument();
  await analyze();
  const local = summary()?.result;
  await confirm();
  document.aiAnalysis = emptyAiAnalysisState("confirming");
  assert.deepEqual(summary()?.result, local);
  assert.equal(fetch.mock.callCount(), 0);

  document.aiAnalysis = emptyAiAnalysisState();
  await confirm();
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(summary()?.result, local);
});

test("explicit confirmation sends the selected text and merges eligible AI evidence", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (...args: Parameters<typeof globalThis.fetch>) => {
    assert.equal(args.length, 2);
    return Response.json(validated);
  });
  const { document, analyze, confirm, summary } = createDocument();
  await analyze();
  document.aiAnalysis = emptyAiAnalysisState("confirming");
  await confirm();

  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, "/api/openai/extract");
  assert.equal(options?.method, "POST");
  assert.deepEqual(JSON.parse(String(options?.body)), {
    confirmed: true, synthetic: true, documentId,
    sections: sections.map(({ text, pageNumber }) => ({ text, pageNumber })),
  });
  const result = summary()?.result;
  assert.deepEqual(result?.items.map(({ text, method }) => [text, method]), [["Asthma", "both"], ["Latex", "rule-based"]]);
  assert.deepEqual(result?.items[0].evidence.map(({ pageNumber, sourceText }) => [pageNumber, sourceText]),
    [[1, document.items?.[0].sourceText], [2, quote]]);
  assert.equal(result?.items[0].humanVerified, false);
  assert.equal(result?.items[0].requiresHumanVerification, true);
  assert.deepEqual(result?.needsReview, validated.needsReview);
});

test("an AI HTTP failure or network failure preserves local findings", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ error: "ai_unavailable" }, { status: 503 }));
  fetch.mock.mockImplementationOnce(async () => { throw new TypeError("Network unavailable"); });
  const { document, analyze, confirm, summary } = createDocument();
  await analyze();
  const local = summary()?.result;

  for (let attempt = 0; attempt < 2; attempt++) {
    document.aiAnalysis = emptyAiAnalysisState("confirming");
    await confirm();
    assert.equal(summary()?.aiStatus, "error");
    assert.deepEqual(summary()?.result, local);
  }
});

test("switching documents while AI is pending keeps late findings with the original document", async (t) => {
  const reply = Promise.withResolvers<Response>();
  t.mock.method(globalThis, "fetch", () => reply.promise);
  const { document, analyze, confirm, summary } = createDocument();
  await analyze();
  const second = { id: "other-fictional-note" };
  document.aiAnalysis = emptyAiAnalysisState("confirming");
  const pending = confirm();
  assert.equal(summary()?.aiStatus, "processing");
  const switched = getUnifiedDocumentSummary([document, second], second.id);
  assert.equal(switched?.document.id, second.id);

  reply.resolve(Response.json(validated));
  await pending;
  assert.deepEqual(getUnifiedDocumentSummary([document, second], second.id), switched);
  assert.equal(summary()?.result.items[0].method, "both");
});
