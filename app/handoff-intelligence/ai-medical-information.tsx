"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { matchesNarrativeDemo, narrativeDemo } from "@/src/data/narrative-demo";
import type { MedicalExtractionDocument } from "@/src/lib/ai-medical-extraction";
import { medicalInformationCategories } from "@/src/lib/extract-medical-information";
import { emptyAiAnalysisState, readAiAnalysisResponse, readAiAnalysisResult } from "./ai-analysis-state";

export function AiMedicalInformation({ sections }: { sections: MedicalExtractionDocument["sections"] }) {
  const [storedState, setState] = useState(emptyAiAnalysisState);
  // Fast Refresh can preserve a ready state written before needsReview was added.
  const state = useMemo(() => storedState.status === "ready" ? readAiAnalysisResult(storedState) : storedState, [storedState]);
  const activeRequest = useRef<AbortController | null>(null);
  const results = useRef<HTMLElement | null>(null);
  const noticeId = useId();
  const resultsId = useId();
  useEffect(() => () => activeRequest.current?.abort(), []);
  useEffect(() => {
    if (process.env.NODE_ENV === "development" && state.status === "ready" && results.current) {
      console.info(`[AI extraction] UI ${JSON.stringify({
        receivedByUi: state.items.length,
        displayed: results.current.querySelectorAll("[data-ai-finding]").length,
        needsHumanReview: state.needsReview.length,
        followUp: {
          receivedByUi: state.items.filter(({ category }) => category === "follow-up").length,
          displayed: results.current.querySelectorAll('[data-ai-finding="follow-up"]').length,
        },
      })}`);
    }
  }, [state]);

  async function analyze() {
    if (state.status !== "confirming" || activeRequest.current || !matchesNarrativeDemo(sections)) return;

    const controller = new AbortController();
    activeRequest.current = controller;
    setState(emptyAiAnalysisState("processing"));
    try {
      const response = await fetch("/api/openai/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmed: true,
          documentId: narrativeDemo.documentId,
          sections: sections.map(({ text, pageNumber }) => ({ text, pageNumber })),
        }),
        signal: controller.signal,
      });
      const nextState = await readAiAnalysisResponse(response);
      if (!controller.signal.aborted) setState(nextState);
    } catch {
      if (!controller.signal.aborted) setState(emptyAiAnalysisState("error"));
    } finally {
      activeRequest.current = null;
    }
  }

  if (!matchesNarrativeDemo(sections)) {
    return <p className="mt-4 text-sm text-slate-600">AI analysis is available for the fictional unstructured discharge note fixture.</p>;
  }

  const buttonStyle = "min-h-11 rounded-lg border border-teal-800 px-3 text-sm font-semibold text-teal-900 enabled:hover:bg-teal-50 disabled:opacity-60";
  return (
    <section className="mt-4 border-t border-slate-200 pt-4">
      <p id={noticeId} className="mb-2 text-sm text-slate-700">
        AI analysis sends this fictional document’s extracted text to OpenAI, an external AI service. Human verification is required for every finding.
      </p>
      {state.status === "confirming" ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-describedby={noticeId} onClick={analyze} className={buttonStyle}>Confirm and send text to OpenAI</button>
          <button type="button" onClick={() => setState(emptyAiAnalysisState())} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100">Cancel</button>
        </div>
      ) : (
        <button
          type="button"
          aria-describedby={noticeId}
          onClick={() => setState(emptyAiAnalysisState("confirming"))}
          disabled={state.status === "processing"}
          className={buttonStyle}
        >
          Analyze with AI
        </button>
      )}
      {state.status === "processing" && <p role="status" className="mt-2 text-sm text-slate-700">Analyzing the fictional document…</p>}
      {state.status === "error" && (
        <p role="alert" className="mt-2 text-sm text-slate-700">AI analysis is unavailable. Check the local OpenAI setup or try again later.</p>
      )}
      {state.status === "ready" && (
        <section ref={results} aria-labelledby={resultsId} className="mt-4">
          <h4 id={resultsId} className="font-semibold text-navy">AI-generated findings</h4>
          <p role="status" className="mt-1 text-sm text-slate-600">
            {state.items.length === 0 ? "No findings passed value validation." : "Human verification required. Review each quotation in the original document."}
          </p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {medicalInformationCategories.map(({ id, label }) => {
              const items = state.items.filter(({ category }) => category === id);
              return (
                <section key={id} className="min-w-0 rounded-lg border border-slate-200 bg-canvas p-3">
                  <h5 className="text-sm font-semibold text-navy">{label}</h5>
                  {items.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-600">No validated AI findings</p>
                  ) : (
                    <ul className="mt-2 grid gap-2">
                      {items.map((item) => (
                        <li key={item.text} data-ai-finding={process.env.NODE_ENV === "development" ? id : undefined} className="rounded-lg border border-slate-200 bg-white p-3">
                          <p className="text-sm font-semibold wrap-anywhere text-navy">{item.text}</p>
                          <p className="mt-1 text-xs text-slate-600">
                            {item.pageNumber !== undefined && `Page ${item.pageNumber} · `}Verification required
                          </p>
                          <blockquote className="mt-2 border-l-2 border-teal-600 pl-3 text-sm wrap-anywhere whitespace-pre-wrap text-slate-700">{item.sourceText}</blockquote>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
          {state.needsReview.length > 0 && (
            <section className="mt-4 border-t border-slate-200 pt-4">
              <h5 className="font-semibold text-navy">Needs Human Review</h5>
              <p className="mt-1 text-sm text-slate-600">
                The source quotations were located in the document. The proposed interpretations have not been verified.
              </p>
              <ul className="mt-2 grid gap-2">
                {state.needsReview.map((item) => (
                  <li key={JSON.stringify([item.category, item.proposedValue, item.sourceText])} className="rounded-lg border border-slate-200 bg-canvas p-3">
                    <p className="text-sm font-semibold text-navy">{medicalInformationCategories.find(({ id }) => id === item.category)?.label}</p>
                    <p className="mt-1 text-sm wrap-anywhere text-slate-700">Proposed interpretation &mdash; {item.proposedValue}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      {item.pageNumber !== undefined && `Page ${item.pageNumber} · `}
                      {item.reason === "incomplete-interpretation" ? "Documented details are missing from the proposed value" : "The proposed value is uncertain"}
                    </p>
                    <blockquote className="mt-2 border-l-2 border-teal-600 pl-3 text-sm wrap-anywhere whitespace-pre-wrap text-slate-700">{item.sourceText}</blockquote>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </section>
      )}
    </section>
  );
}
