"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { ExtractedMedicalItem } from "@/src/lib/extract-medical-information";
import type { AiAnalysisState } from "./ai-analysis-state";
import { AiMedicalInformation } from "./ai-medical-information";
import { analyzeMedicalDocument, type LocalAnalysis } from "./document-analysis";
import type { LocalAnalysisPhase } from "./document-comparison-workflow";
import type { DocumentTextSection, ReadingProgress } from "./document-reading";
import { OriginalDocumentPreview } from "./original-document-preview";

type ReadingState =
  | { status: "idle" }
  | { status: "reading"; progress: ReadingProgress }
  | { status: "ready"; sections: DocumentTextSection[] }
  | { status: "error"; message: string };

/** Reads a document's text without analyzing it. Resolves false when no usable text was found. */
export type ReadForRecords = () => Promise<boolean>;

export function MedicalDocumentReader({ file, isPdf, documentId, analyzedLocally, aiAnalysis, onRead, onExtract, onAiAnalysis, readerRef }: {
  file: File;
  isPdf: boolean;
  documentId: string;
  analyzedLocally: boolean;
  aiAnalysis?: AiAnalysisState;
  /** Called once the text has been read, so the document can be added to the person's records. */
  onRead: (sections: readonly DocumentTextSection[]) => void;
  onExtract: (items: ExtractedMedicalItem[]) => void;
  onAiAnalysis: (analysis: AiAnalysisState) => void;
  readerRef: Ref<ReadForRecords>;
}) {
  const [state, setState] = useState<ReadingState>({ status: "idle" });
  const [analysisError, setAnalysisError] = useState(false);
  // "Read all" and "Read Document" only read the text and add it to the records. Pressing Analyze sorts it
  // into medications, allergies and the rest, with RENEW's own reader and the AI read together.
  const [aiRunToken, setAiRunToken] = useState(0);
  const activeRead = useRef<AbortController | null>(null);
  const readTask = useRef<Promise<DocumentTextSection[]> | null>(null);
  const readSections = useRef<DocumentTextSection[] | null>(null);
  const completedAnalysis = useRef<LocalAnalysis | null>(null);
  const activeAnalysis = useRef<{
    phase: LocalAnalysisPhase;
    listeners: Set<(phase: LocalAnalysisPhase) => void>;
    promise: Promise<LocalAnalysis>;
  } | null>(null);

  useEffect(() => () => activeRead.current?.abort(), []);

  async function readSource(controller: AbortController) {
    setState({ status: "reading", progress: { message: "Opening document…" } });
    const { signal } = controller;
    function report(progress: ReadingProgress) {
      if (!signal.aborted) setState({ status: "reading", progress });
    }

    try {
      let sections: DocumentTextSection[];
      if (isPdf) {
        const { extractPdfText } = await import("./pdf-text");
        sections = await extractPdfText(file, signal, report);
      } else {
        const { createOcrReader } = await import("./ocr-text");
        const reader = createOcrReader(signal, report);
        try {
          const text = await reader.recognize(file, "Running OCR on the image…");
          sections = [{
            text,
            method: "OCR",
            notice: text ? undefined : "OCR did not recognize text in this image. Review the original image.",
          }];
        } finally {
          await reader.dispose();
        }
      }
      signal.throwIfAborted();
      if (!sections.some(({ text }) => text.trim())) {
        setState({ status: "error", message: "No usable text was found. Check the original document or choose another file." });
        return sections;
      }
      readSections.current = sections;
      setState({ status: "ready", sections });
      onRead(sections);
      return sections;
    } catch (error) {
      if (!signal.aborted) {
        console.error(`Could not read ${file.name}`, error);
        let message = "Could not read this image with OCR. Try again or choose another image.";
        if (isPdf) {
          message = error instanceof Error && error.name === "PasswordException"
            ? "This PDF is password protected. Choose an unlocked PDF to read its text."
            : "Could not read this PDF. Try again or choose another PDF.";
        }
        setState({
          status: "error",
          message,
        });
      }
      throw error;
    }
  }

  function readDocument() {
    if (readSections.current) return Promise.resolve(readSections.current);
    if (readTask.current) return readTask.current;

    const controller = new AbortController();
    activeRead.current = controller;
    readTask.current = readSource(controller).finally(() => {
      activeRead.current = null;
      readTask.current = null;
    });
    return readTask.current;
  }

  function analyze(onProgress?: (phase: LocalAnalysisPhase) => void) {
    if (completedAnalysis.current) return Promise.resolve(completedAnalysis.current);
    if (activeAnalysis.current) {
      if (onProgress) {
        activeAnalysis.current.listeners.add(onProgress);
        onProgress(activeAnalysis.current.phase);
      }
      return activeAnalysis.current.promise;
    }

    setAnalysisError(false);
    const listeners = new Set(onProgress ? [onProgress] : []);
    let phase: LocalAnalysisPhase = "reading";
    const promise = analyzeMedicalDocument(documentId, async () => {
      const sections = await readDocument();
      if (!sections.some(({ text }) => text.trim())) return undefined;
      phase = "extracting";
      if (activeAnalysis.current) activeAnalysis.current.phase = phase;
      listeners.forEach((listener) => listener(phase));
      await new Promise((resolve) => setTimeout(resolve, 0));
      return sections;
    }, (items) => onExtract(items)).then((result) => {
      if (!result) throw new Error("No usable document text.");
      completedAnalysis.current = result;
      return result;
    }).catch((error: unknown) => {
      if (phase === "extracting") setAnalysisError(true);
      throw error;
    }).finally(() => {
      activeAnalysis.current = null;
    });
    activeAnalysis.current = { phase, listeners, promise };
    return promise;
  }

  useImperativeHandle(readerRef, () => () => readDocument().then(
    (sections) => sections.some(({ text }) => text.trim()),
    () => false,
  ));

  return (
    <div className="mt-3 min-w-0 border-t border-slate-200 pt-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={state.status === "reading"}
          onClick={() => {
            setAiRunToken((token) => token + 1);
            void analyze().catch(() => {});
          }}
          className="min-h-11 rounded-lg bg-teal-800 px-3 text-sm font-semibold text-ink enabled:hover:bg-teal-900 disabled:opacity-60"
        >
          Analyze Medical Document
        </button>
        {state.status !== "ready" && (
          <button
            type="button"
            aria-label={`Read Document: ${file.name}`}
            disabled={state.status === "reading"}
            onClick={() => { void readDocument().catch(() => {}); }}
            className="min-h-11 rounded-lg border border-teal-800 px-3 text-sm font-semibold text-teal-900 enabled:hover:bg-teal-50 disabled:opacity-60"
          >
            Read Document
          </button>
        )}
      </div>
      {state.status === "reading" && (
        <div className="mt-2 space-y-1">
          <p role="status" className="text-sm text-slate-700">{state.progress.message}</p>
          <progress aria-label="Document reading progress" max={100} value={state.progress.percent} className="w-full max-w-xs accent-teal-800" />
        </div>
      )}
      {state.status === "error" && (
        <p role="alert" className="mt-2 text-sm text-slate-700">{state.message}</p>
      )}
      {analysisError && <p role="alert" className="mt-2 text-sm text-slate-700">Could not extract medical information. Try again.</p>}
      {state.status === "ready" && (
        <>
          {!analyzedLocally && (
            <p role="status" className="mt-2 text-sm font-semibold text-teal-800">
              Read and added to your records. Choose Analyze Medical Document to sort it into medications, allergies, and more.
            </p>
          )}
          {analyzedLocally && (
            <AiMedicalInformation
              documentId={documentId}
              sections={state.sections}
              analysis={aiAnalysis}
              runToken={aiRunToken}
              onAnalysisChange={onAiAnalysis}
            />
          )}
          {state.sections.some((section) => section.method === "OCR") && (
            <p className="my-3 rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900">
              OCR reads printed English text and may contain errors. Check the recognized text against the original document.
            </p>
          )}
          <OriginalDocumentPreview documentId={documentId} file={file} pageCount={isPdf ? state.sections.length : undefined} />
          <details>
            <summary className="w-fit cursor-pointer rounded-sm py-1 text-sm font-semibold text-teal-800">
              Extracted text{isPdf && ` (${state.sections.length} ${state.sections.length === 1 ? "page" : "pages"})`}
            </summary>
            <div className="mt-3 grid gap-3">
              {state.sections.map(({ pageNumber, text, method, notice }) => (
                <section key={pageNumber ?? "image"} className="min-w-0 rounded-lg border border-slate-200 bg-surface p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold text-navy">{pageNumber ? `Page ${pageNumber}` : "Image text"}</h4>
                    <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-900">{method}</span>
                  </div>
                  {text && <p className="mt-2 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-navy">{text}</p>}
                  {notice && <p className="mt-2 text-sm text-slate-600">{notice}</p>}
                </section>
              ))}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
