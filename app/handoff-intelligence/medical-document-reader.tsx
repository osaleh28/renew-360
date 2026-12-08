"use client";

import { useEffect, useRef, useState } from "react";
import type { ExtractedMedicalItem } from "@/src/lib/extract-medical-information";
import { AiMedicalInformation } from "./ai-medical-information";
import type { DocumentTextSection, ReadingProgress } from "./document-reading";
import { OriginalDocumentPreview } from "./original-document-preview";
import { StructuredMedicalInformation } from "./structured-medical-information";

type ReadingState =
  | { status: "idle" }
  | { status: "reading"; progress: ReadingProgress }
  | { status: "ready"; sections: DocumentTextSection[] }
  | { status: "error"; message: string };

export function MedicalDocumentReader({ file, isPdf, documentId, items, onExtract }: {
  file: File;
  isPdf: boolean;
  documentId: string;
  items?: readonly ExtractedMedicalItem[];
  onExtract: (items: ExtractedMedicalItem[]) => void;
}) {
  const [state, setState] = useState<ReadingState>({ status: "idle" });
  const activeRead = useRef<AbortController | null>(null);

  useEffect(() => () => activeRead.current?.abort(), []);

  async function readDocument() {
    if (activeRead.current) return;

    const controller = new AbortController();
    activeRead.current = controller;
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
      if (!signal.aborted) setState({ status: "ready", sections });
    } catch (error) {
      if (!signal.aborted) {
        let message = "Could not read this image with OCR. Try again or choose another fictional image.";
        if (isPdf) {
          message = error instanceof Error && error.name === "PasswordException"
            ? "This PDF is password protected. Choose an unlocked fictional PDF to read its text."
            : "Could not read this PDF. Try again or choose another fictional PDF.";
        }
        setState({
          status: "error",
          message,
        });
      }
    } finally {
      activeRead.current = null;
    }
  }

  return (
    <div className="mt-3 min-w-0 border-t border-slate-200 pt-3">
      {state.status !== "ready" && (
        <button
          type="button"
          aria-label={`Read Document: ${file.name}`}
          disabled={state.status === "reading"}
          onClick={readDocument}
          className="min-h-11 rounded-lg bg-teal-800 px-3 text-sm font-semibold text-white enabled:hover:bg-teal-900 disabled:opacity-60"
        >
          Read Document
        </button>
      )}
      {state.status === "reading" && (
        <div className="mt-2 space-y-1">
          <p role="status" className="text-sm text-slate-700">{state.progress.message}</p>
          <progress aria-label="Document reading progress" max={100} value={state.progress.percent} className="w-full max-w-xs accent-teal-800" />
        </div>
      )}
      {state.status === "error" && (
        <p role="alert" className="mt-2 text-sm text-slate-700">{state.message}</p>
      )}
      {state.status === "ready" && (
        <>
          {state.sections.some((section) => section.method === "OCR") && (
            <p className="mb-3 rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900">
              OCR reads printed English text and may contain errors. Check the recognized text against the original document.
            </p>
          )}
          <OriginalDocumentPreview documentId={documentId} file={file} pageCount={isPdf ? state.sections.length : undefined} />
          <details open>
            <summary className="w-fit cursor-pointer rounded-sm py-1 text-sm font-semibold text-teal-800">
              Extracted text{isPdf && ` (${state.sections.length} ${state.sections.length === 1 ? "page" : "pages"})`}
            </summary>
            <div className="mt-3 grid gap-3">
              {state.sections.map(({ pageNumber, text, method, notice }) => (
                <section key={pageNumber ?? "image"} className="min-w-0 rounded-lg border border-slate-200 bg-white p-3">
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
          <StructuredMedicalInformation
            documentId={documentId}
            sections={state.sections}
            items={items}
            onExtract={onExtract}
          />
          {process.env.NODE_ENV === "development" && <AiMedicalInformation sections={state.sections} />}
        </>
      )}
    </div>
  );
}
