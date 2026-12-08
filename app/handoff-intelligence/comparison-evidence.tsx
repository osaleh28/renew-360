"use client";

import { useState } from "react";
import type { ComparisonFinding } from "@/src/lib/compare-medical-documents";
import type { ExtractedMedicalItem } from "@/src/lib/extract-medical-information";
import { openOriginalDocument } from "./original-document-preview";

function EvidenceSnippet({ item, title }: { item: ExtractedMedicalItem; title: string }) {
  const [previewUnavailable, setPreviewUnavailable] = useState(false);
  const pageNumber = item.pageNumber;
  const action = pageNumber === undefined ? "Open original document" : "Open page " + pageNumber;

  return (
    <li className="min-w-0 rounded-lg border border-slate-200 bg-canvas p-3">
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
        {pageNumber !== undefined && (
          <span className="rounded bg-white px-2 py-1 text-navy">Page {pageNumber}</span>
        )}
        <span className="rounded bg-teal-50 px-2 py-1 text-teal-900">
          {item.method === "OCR" ? "OCR — Verify Against Original." : "PDF text"}
        </span>
        {item.method === "PDF text" && item.reviewReasons.length > 0 && (
          <span className="text-slate-600">Source needs review</span>
        )}
      </div>
      <blockquote className="mt-3 border-l-2 border-teal-600 pl-3 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-navy">
        {item.sourceText}
      </blockquote>
      <button
        type="button"
        onClick={() => setPreviewUnavailable(!openOriginalDocument(item.documentId, pageNumber))}
        aria-label={action + " of " + title}
        className="mt-1 inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-950"
      >
        {action}
      </button>
      {previewUnavailable && <p role="status" className="text-sm text-slate-600">Original preview unavailable.</p>}
    </li>
  );
}

function EvidenceQuotes({ items, documentId, title }: {
  items: readonly ExtractedMedicalItem[];
  documentId: string;
  title: string;
}) {
  const quotes = items.filter((item) => item.documentId === documentId && item.sourceText.trim());

  return (
    <>
      {quotes.length > 0 && (
        <ul className="mt-2 grid gap-2">
          {quotes.map((item) => (
            <EvidenceSnippet key={item.sectionIndex + "-" + item.sourceStart} item={item} title={title} />
          ))}
        </ul>
      )}
      {quotes.length < items.length && <UnavailableEvidence />}
    </>
  );
}

function UnavailableEvidence() {
  return <p className="mt-2 text-sm text-slate-600">Source evidence unavailable.</p>;
}

export function DocumentEvidence({ documentId, title, evidence, context }: {
  documentId: string;
  title: string;
  evidence: ComparisonFinding["document1"];
  context: readonly ExtractedMedicalItem[];
}) {
  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <h6 className="text-sm font-bold wrap-anywhere text-navy">{title}</h6>
      {evidence.documentId !== documentId ? (
        <UnavailableEvidence />
      ) : evidence.items.length ? (
        <EvidenceQuotes items={evidence.items} documentId={documentId} title={title} />
      ) : (
        <p className="mt-2 text-sm text-slate-600">Not identified in extracted information.</p>
      )}
      {context.length > 0 && (
        <div className="mt-3 border-t border-slate-200 pt-2">
          <p className="text-xs font-semibold text-navy">Also listed in both records</p>
          <EvidenceQuotes items={context} documentId={documentId} title={title} />
        </div>
      )}
    </section>
  );
}
