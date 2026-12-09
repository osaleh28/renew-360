import type { LocalAnalysis } from "./document-analysis";
import { compareUnifiedDocuments, type DocumentComparisonResult, type DocumentComparisonSource } from "./document-comparison-data.ts";
export type LocalAnalysisPhase = "reading" | "extracting";
export type AnalyzeForComparison = (onProgress: (phase: LocalAnalysisPhase) => void) => Promise<LocalAnalysis>;
export type ComparisonProgress =
  | { phase: LocalAnalysisPhase; name: string }
  | { phase: "comparing" };

function hasCurrentAnalysis(document: DocumentComparisonSource) {
  return document.sections?.some(({ text }) => text.trim()) &&
    document.items?.every(({ documentId }) => documentId === document.id);
}

export function createDocumentComparisonWorkflow() {
  let active: AbortController | undefined;

  function cancel() {
    active?.abort();
    active = undefined;
  }

  async function run({ first, second, getAnalyzer, onProgress, onComplete, onError }: {
    first: DocumentComparisonSource;
    second: DocumentComparisonSource;
    getAnalyzer: (id: string) => AnalyzeForComparison | undefined;
    onProgress: (progress: ComparisonProgress) => void;
    onComplete: (result: DocumentComparisonResult) => void;
    onError: (message: string) => void;
  }) {
    if (active || first.id === second.id) return;
    const controller = new AbortController();
    active = controller;
    let failure = "The comparison could not be completed. Try again.";

    async function prepare(document: DocumentComparisonSource) {
      if (hasCurrentAnalysis(document)) return document;
      let phase: LocalAnalysisPhase = "reading";
      const advance = (next: LocalAnalysisPhase) => {
        phase = next;
        if (!controller.signal.aborted) onProgress({ phase, name: document.name });
      };
      advance("reading");
      try {
        const analysis = await getAnalyzer(document.id)?.(advance);
        if (!analysis) throw new Error("Reader unavailable.");
        const prepared = { ...document, ...analysis };
        if (!hasCurrentAnalysis(prepared)) throw new Error("Local analysis unavailable.");
        return prepared;
      } catch (error) {
        failure = phase === "reading"
          ? `Could not read usable text from ${document.name}. Check the file and try again.`
          : `Could not extract medical information from ${document.name}. Try again.`;
        throw error;
      }
    }

    try {
      const left = await prepare(first);
      if (controller.signal.aborted) return;
      const right = await prepare(second);
      if (controller.signal.aborted) return;

      onProgress({ phase: "comparing" });
      // Give the browser a chance to show progress before the synchronous comparison.
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (controller.signal.aborted) return;
      const result = compareUnifiedDocuments([left, right], first.id, second.id);
      if (result) onComplete(result);
      else onError(failure);
    } catch {
      if (!controller.signal.aborted) onError(failure);
    } finally {
      if (active === controller) active = undefined;
    }
  }

  return { cancel, run };
}
