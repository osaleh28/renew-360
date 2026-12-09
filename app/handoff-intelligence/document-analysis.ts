import { extractMedicalInformation, type ExtractedMedicalItem } from "../../src/lib/extract-medical-information.ts";
import { emptyAiAnalysisState, readAiAnalysisResponse, type AiAnalysisState } from "./ai-analysis-state.ts";
import type { DocumentTextSection } from "./document-reading";

export type LocalAnalysis = { items: ExtractedMedicalItem[]; sections: readonly DocumentTextSection[] };

export async function analyzeMedicalDocument(
  documentId: string,
  readDocument: () => Promise<readonly DocumentTextSection[] | undefined>,
  onExtract: (items: ExtractedMedicalItem[], sections: readonly DocumentTextSection[]) => void,
) {
  const sections = await readDocument();
  if (!sections) return undefined;
  const items = extractMedicalInformation(documentId, sections);
  onExtract(items, sections);
  return { items, sections };
}

export async function confirmAiEnhancement({ documentId, sections, status, signal, onAnalysisChange }: {
  documentId: string;
  sections: readonly DocumentTextSection[];
  status: AiAnalysisState["status"];
  signal: AbortSignal;
  onAnalysisChange: (analysis: AiAnalysisState) => void;
}) {
  if (status !== "confirming" || signal.aborted || !sections.some(({ text }) => text.trim())) return;

  onAnalysisChange(emptyAiAnalysisState("processing"));
  try {
    const response = await fetch("/api/openai/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        confirmed: true,
        synthetic: true,
        documentId,
        sections: sections.map(({ text, pageNumber }) => ({ text, pageNumber })),
      }),
      signal,
    });
    const analysis = await readAiAnalysisResponse(response, documentId);
    if (!signal.aborted) onAnalysisChange(analysis);
  } catch {
    if (!signal.aborted) onAnalysisChange(emptyAiAnalysisState("error"));
  }
}
