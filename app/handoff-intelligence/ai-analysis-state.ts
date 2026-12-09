import type { AiExtractedMedicalItem, AiMedicalExtractionResult, AiMedicalItemForReview } from "../../src/lib/ai-medical-extraction";
import { medicalInformationCategories } from "../../src/lib/extract-medical-information.ts";

type PendingStatus = "idle" | "confirming" | "processing" | "error";
export type AiAnalysisState = AiMedicalExtractionResult & { status: PendingStatus | "ready" };

export function emptyAiAnalysisState(status: PendingStatus = "idle"): AiAnalysisState {
  return { status, items: [], needsReview: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonblankString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function hasFindingFields(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && medicalInformationCategories.some(({ id }) => id === value.category) &&
    isNonblankString(value.sourceText) && isNonblankString(value.documentId) &&
    (value.pageNumber === undefined || (typeof value.pageNumber === "number" && Number.isSafeInteger(value.pageNumber) && value.pageNumber > 0)) &&
    value.method === "AI-assisted" && value.humanVerified === false && value.requiresHumanVerification === true;
}

function isAcceptedItem(value: unknown): value is AiExtractedMedicalItem {
  return hasFindingFields(value) && isNonblankString(value.text) && !("proposedValue" in value);
}

function isReviewItem(value: unknown): value is AiMedicalItemForReview {
  return hasFindingFields(value) && isNonblankString(value.proposedValue) && !("text" in value) &&
    (value.reason === "incomplete-interpretation" || value.reason === "uncertain-interpretation");
}

export function readAiAnalysisResult(input: unknown): AiAnalysisState {
  if (!isRecord(input) || !Array.isArray(input.items) || !input.items.every(isAcceptedItem)) {
    return emptyAiAnalysisState("error");
  }

  // Older responses and ready states omit this field. A present field must contain valid review items.
  const needsReview = input.needsReview === undefined ? [] : input.needsReview;
  if (!Array.isArray(needsReview) || !needsReview.every(isReviewItem)) {
    return emptyAiAnalysisState("error");
  }

  return { status: "ready", items: input.items, needsReview };
}

export async function readAiAnalysisResponse(response: Response, expectedDocumentId?: string): Promise<AiAnalysisState> {
  if (!response.ok) return emptyAiAnalysisState("error");

  try {
    const input: unknown = await response.json();
    const analysis = readAiAnalysisResult(input);
    if (expectedDocumentId !== undefined &&
      (analysis.items.some(({ documentId }) => documentId !== expectedDocumentId) ||
        analysis.needsReview.some(({ documentId }) => documentId !== expectedDocumentId))) {
      return emptyAiAnalysisState("error");
    }
    return analysis;
  } catch {
    return emptyAiAnalysisState("error");
  }
}
