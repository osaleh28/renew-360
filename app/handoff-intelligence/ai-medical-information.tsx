"use client";

import { useEffect, useId, useRef } from "react";
import { emptyAiAnalysisState, type AiAnalysisState } from "./ai-analysis-state";
import { confirmAiEnhancement } from "./document-analysis";
import type { DocumentTextSection } from "./document-reading";

export function AiMedicalInformation({ documentId, sections, analysis, onAnalysisChange }: {
  documentId: string;
  sections: readonly DocumentTextSection[];
  analysis?: AiAnalysisState;
  onAnalysisChange: (analysis: AiAnalysisState) => void;
}) {
  const status = analysis?.status ?? "idle";
  const activeRequest = useRef<AbortController | null>(null);
  const enhanceButton = useRef<HTMLButtonElement>(null);
  const noticeId = useId();
  const confirmationId = useId();
  const hasText = sections.some(({ text }) => text.trim());
  useEffect(() => () => activeRequest.current?.abort(), []);

  async function enhance() {
    if (status !== "confirming" || activeRequest.current || !hasText) return;

    const controller = new AbortController();
    activeRequest.current = controller;
    try {
      await confirmAiEnhancement({ documentId, sections, status, signal: controller.signal, onAnalysisChange });
    } finally {
      activeRequest.current = null;
    }
  }

  if (!hasText || status === "ready") return null;

  const buttonStyle = "min-h-11 rounded-lg border border-teal-800 px-3 text-sm font-semibold text-teal-900 enabled:hover:bg-teal-50 disabled:opacity-60";
  return (
    <div className="my-3 rounded-lg border border-slate-200 bg-white p-3">
      <p id={noticeId} className="mb-2 text-sm text-slate-700">
        Optional AI enhancement sends this document’s extracted text to OpenAI. Only send fictional demonstration data approved for external processing.
      </p>
      <button
        ref={enhanceButton}
        type="button"
        aria-describedby={noticeId}
        aria-expanded={status === "confirming"}
        aria-controls={confirmationId}
        onClick={() => onAnalysisChange(emptyAiAnalysisState(status === "confirming" ? "idle" : "confirming"))}
        disabled={status === "processing"}
        className={buttonStyle}
      >
        Enhance with AI
      </button>
      <div id={confirmationId} hidden={status !== "confirming"} className="mt-2">
        {status === "confirming" && (
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-describedby={noticeId} onClick={enhance} className={buttonStyle}>
              Confirm this fictional document is approved and send to OpenAI
            </button>
            <button
              type="button"
              onClick={() => {
                onAnalysisChange(emptyAiAnalysisState());
                enhanceButton.current?.focus();
              }}
              className="min-h-11 rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Continue with local results
            </button>
          </div>
        )}
      </div>
      {status === "processing" && <p role="status" className="mt-2 text-sm text-slate-700">Enhancing the summary with AI…</p>}
      {status === "error" && (
        <p role="alert" className="mt-2 text-sm text-slate-700">AI enhancement failed. Your local findings are still available. Check the local OpenAI setup or try again later.</p>
      )}
    </div>
  );
}
