"use client";

import { useEffect, useRef } from "react";
import type { AiAnalysisState } from "./ai-analysis-state";
import { confirmAiEnhancement } from "./document-analysis";
import type { DocumentTextSection } from "./document-reading";

/**
 * Runs the AI read automatically once a document has been analyzed locally, so one
 * "Analyze Medical Document" button does both. Shows progress, and a retry if it fails.
 */
export function AiMedicalInformation({ documentId, sections, analysis, runToken, onAnalysisChange }: {
  documentId: string;
  sections: readonly DocumentTextSection[];
  analysis?: AiAnalysisState;
  /** Changes each time the person presses Analyze; a new value starts an AI read. */
  runToken: number;
  onAnalysisChange: (analysis: AiAnalysisState) => void;
}) {
  const status = analysis?.status ?? "idle";
  const activeRequest = useRef<AbortController | null>(null);
  const startedFor = useRef<number | null>(null);
  const hasText = sections.some(({ text }) => text.trim());
  const latest = useRef({ documentId, sections, onAnalysisChange });
  useEffect(() => { latest.current = { documentId, sections, onAnalysisChange }; });
  useEffect(() => () => {
    // Cancel a read in flight. If React mounts this again (as it does once in development),
    // forget the run so the effect below starts it afresh instead of leaving it stuck.
    if (activeRequest.current) {
      activeRequest.current.abort();
      activeRequest.current = null;
      startedFor.current = null;
    }
  }, []);

  function enhance() {
    if (activeRequest.current || !hasText) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    const { documentId: id, sections: text, onAnalysisChange: report } = latest.current;
    void confirmAiEnhancement({ documentId: id, sections: text, status: "confirming", signal: controller.signal, onAnalysisChange: report })
      .finally(() => { if (activeRequest.current === controller) activeRequest.current = null; });
  }

  useEffect(() => {
    if (runToken === 0 || startedFor.current === runToken) return;
    startedFor.current = runToken;
    if (status === "ready" || status === "processing") return;
    enhance();
  // enhance reads the latest props through a ref; only a new Analyze press should start a run.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runToken]);

  if (!hasText || status === "ready" || status === "idle") return null;

  return (
    <div className="my-3 rounded-lg border border-slate-200 bg-surface p-3">
      {status === "processing" && <p role="status" className="text-sm text-slate-700">Taking a deeper look with AI…</p>}
      {status === "error" && (
        <>
          <p role="alert" className="text-sm text-slate-700">The AI read isn’t available right now. Your findings from RENEW’s own reader are still here.</p>
          <button
            type="button"
            onClick={enhance}
            className="mt-2 min-h-11 rounded-lg border border-teal-800 px-3 text-sm font-semibold text-teal-900 hover:bg-teal-50"
          >
            Try the AI read again
          </button>
        </>
      )}
    </div>
  );
}
