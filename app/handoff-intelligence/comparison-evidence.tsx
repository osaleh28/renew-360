"use client";

import { useState } from "react";
import type { UnifiedMedicalEvidence } from "@/src/lib/unify-medical-information";
import { openOriginalDocument } from "./original-document-preview";

function EvidenceSnippet({ citation, title }: { citation: UnifiedMedicalEvidence; title: string }) {
  const [previewUnavailable, setPreviewUnavailable] = useState(false);
  const { pageNumber, method } = citation;
  const action = pageNumber === undefined ? "Open original document" : "Open page " + pageNumber;
  const methodLabel = method === "AI-assisted" ? "AI-assisted" : `Rules (${method})`;

  return (
    <li className="min-w-0 rounded-lg border border-slate-200 bg-canvas p-3">
      <p className="text-xs font-medium text-slate-700">
        {pageNumber === undefined ? "Page number unavailable" : `Page ${pageNumber}`} · {methodLabel}
      </p>
      <blockquote className="mt-2 border-l-2 border-teal-600 pl-3 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-navy">
        {citation.sourceText}
      </blockquote>
      <button
        type="button"
        onClick={() => setPreviewUnavailable(!openOriginalDocument(citation.documentId, pageNumber))}
        aria-label={action + " of " + title}
        className="mt-1 inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-950"
      >
        {action}
      </button>
      {previewUnavailable && <p role="status" className="mt-1 text-sm text-slate-600">Original preview unavailable.</p>}
    </li>
  );
}

export function DocumentEvidence({ title, citations, incomplete }: {
  title: string;
  citations: readonly UnifiedMedicalEvidence[];
  incomplete: boolean;
}) {
  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
      <h6 className="text-sm font-bold wrap-anywhere text-navy">{title}</h6>
      {citations.length > 0 && (
        <ul className="mt-2 grid gap-2">
          {citations.map((citation) => <EvidenceSnippet key={JSON.stringify(citation)} citation={citation} title={title} />)}
        </ul>
      )}
      {incomplete && <p className="mt-2 text-sm text-slate-600">Some supporting source evidence is unavailable.</p>}
    </section>
  );
}
