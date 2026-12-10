"use client";

import { useEffect, useRef, useState } from "react";

const openPreviewEvent = "renew360:open-original-document";

function previewId(documentId: string) {
  return "original-document-" + encodeURIComponent(documentId);
}

export function openOriginalDocument(documentId: string, pageNumber?: number) {
  const preview = document.getElementById(previewId(documentId));
  if (!(preview instanceof HTMLDetailsElement)) return false;

  const opened = preview.dispatchEvent(new CustomEvent(openPreviewEvent, {
    cancelable: true,
    detail: pageNumber,
  }));
  if (!opened) return false;

  preview.querySelector("summary")?.focus({ preventScroll: true });
  preview.scrollIntoView({ block: "start" });
  return true;
}

function ImagePreview({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = image.current;
    if (!element) return;
    const url = URL.createObjectURL(file);
    element.src = url;
    return () => {
      element.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- The image comes from a temporary browser object URL. */}
      <img ref={image} alt={`Original document ${file.name}`} onError={() => setFailed(true)} hidden={failed} className="mt-3 h-auto max-w-full rounded-lg border border-slate-200 bg-surface" />
      {failed && <p role="alert" className="mt-3 text-sm text-slate-700">Could not display the original image.</p>}
    </>
  );
}

function PdfPagePreview({ file, pageNumber }: { file: File; pageNumber: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const controller = new AbortController();
    const { signal } = controller;

    import("./pdf-text")
      .then(({ renderOriginalPdfPage }) => renderOriginalPdfPage(file, pageNumber, element, signal))
      .then(() => { if (!signal.aborted) setStatus("ready"); })
      .catch(() => { if (!signal.aborted) setStatus("error"); });

    return () => {
      controller.abort();
      element.width = 0;
      element.height = 0;
    };
  }, [file, pageNumber]);

  return (
    <>
      {status === "loading" && <p role="status" className="mt-3 text-sm text-slate-700">Loading page {pageNumber}…</p>}
      {status === "error" && <p role="alert" className="mt-3 text-sm text-slate-700">Could not display the original PDF page.</p>}
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Original PDF page ${pageNumber}`}
        hidden={status !== "ready"}
        className="mt-3 h-auto max-w-full rounded-lg border border-slate-200 bg-surface"
      />
    </>
  );
}

export function OriginalDocumentPreview({ documentId, file, pageCount }: {
  documentId: string;
  file: File;
  pageCount?: number;
}) {
  const [open, setOpen] = useState(false);
  const [pageNumber, setPageNumber] = useState(1);
  const previewRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;

    const openPage = (event: Event) => {
      const requestedPage: unknown = event instanceof CustomEvent ? event.detail : undefined;
      if (typeof requestedPage === "number") {
        if (!Number.isInteger(requestedPage) || !pageCount || requestedPage < 1 || requestedPage > pageCount) {
          event.preventDefault();
          return;
        }
        setPageNumber(requestedPage);
      }
      preview.open = true;
      setOpen(true);
    };

    preview.addEventListener(openPreviewEvent, openPage);
    return () => preview.removeEventListener(openPreviewEvent, openPage);
  }, [pageCount]);

  return (
    <details
      id={previewId(documentId)}
      ref={previewRef}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="scroll-mt-4"
    >
      <summary className="w-fit cursor-pointer rounded-sm py-1 text-sm font-semibold text-teal-800">
        Original document
      </summary>
      {open && (pageCount ? (
        <>
          {pageCount > 1 && (
            <label className="mt-2 flex flex-wrap items-center gap-2 text-sm text-navy">
              Original PDF page
              <select
                value={pageNumber}
                onChange={(event) => setPageNumber(Number(event.currentTarget.value))}
                className="min-h-11 rounded-lg border border-slate-300 bg-surface px-2 text-sm"
              >
                {Array.from({ length: pageCount }, (_, index) => (
                  <option key={index + 1} value={index + 1}>Page {index + 1}</option>
                ))}
              </select>
            </label>
          )}
          <PdfPagePreview key={pageNumber} file={file} pageNumber={pageNumber} />
        </>
      ) : <ImagePreview file={file} />)}
    </details>
  );
}
