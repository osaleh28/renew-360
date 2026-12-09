import { unifyMedicalInformation } from "../../src/lib/unify-medical-information.ts";
import { readAiAnalysisResult, type AiAnalysisState } from "./ai-analysis-state.ts";

export type SummaryDocument = {
  id: string;
  items?: Parameters<typeof unifyMedicalInformation>[0];
  aiAnalysis?: AiAnalysisState;
};

export function getUnifiedDocumentSummary<T extends SummaryDocument>(documents: readonly T[], selectedId: string) {
  const document = documents.find(({ id }) => id === selectedId) ?? documents[0];
  return document ? getUnifiedDocumentData(document) : undefined;
}

export function getUnifiedDocumentData<T extends SummaryDocument>(document: T) {
  const belongsToDocument = ({ documentId }: { documentId: string }) => documentId === document.id;
  const savedAnalysis = document.aiAnalysis;
  const analysis = savedAnalysis?.status === "ready" ? readAiAnalysisResult(savedAnalysis) : savedAnalysis;
  const aiResult = analysis?.status === "ready" ? {
    items: analysis.items.filter(belongsToDocument),
    needsReview: analysis.needsReview.filter(belongsToDocument),
  } : undefined;
  const rules = document.items?.filter(belongsToDocument);

  return {
    document,
    result: unifyMedicalInformation(rules ?? [], aiResult),
    ranRules: rules !== undefined,
    aiStatus: aiResult && aiResult.items.length === 0 ? "empty" as const : analysis?.status ?? "idle",
    aiAccepted: aiResult?.items,
  };
}
