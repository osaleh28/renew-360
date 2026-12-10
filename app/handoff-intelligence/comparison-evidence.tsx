"use client";

import { useState } from "react";
import type { EvidenceExcerpt } from "./comparison-snapshot";
import { openOriginalDocument } from "./original-document-preview";

/** Splits a source excerpt so the documented values can be marked within it. */
export function highlightParts(text: string, highlights: readonly string[]) {
  const terms = [...new Set(highlights.map((term) => term.trim()).filter((term) => term.length > 1))]
    .sort((a, b) => b.length - a.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"));
  if (!terms.length) return [{ text, marked: false }];
  // Splitting on one capturing group puts each matched value at an odd index.
  return text.split(new RegExp("(" + terms.join("|") + ")", "i"))
    .map((part, index) => ({ text: part, marked: index % 2 === 1 }))
    .filter(({ text: part }) => part);
}

function EvidenceSnippet({ citation, title, canPreview, highlights }: { citation: EvidenceExcerpt; title: string; canPreview: boolean; highlights: readonly string[] }) {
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
        {highlightParts(citation.sourceText, highlights).map(({ text, marked }, index) => marked
          ? <mark key={index} className="rounded-sm bg-teal-200 px-0.5 text-navy">{text}</mark>
          : text)}
      </blockquote>
      {canPreview && <button
        type="button"
        onClick={() => setPreviewUnavailable(!openOriginalDocument(citation.documentId, pageNumber))}
        aria-label={action + " of " + title}
        className="mt-1 inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-950"
      >
        {action}
      </button>}
      {previewUnavailable && <p role="status" className="mt-1 text-sm text-slate-600">Original preview unavailable.</p>}
    </li>
  );
}

export function DocumentEvidence({ title, citations, incomplete, canPreview = true, highlights = [] }: {
  title: string;
  citations: readonly EvidenceExcerpt[];
  incomplete: boolean;
  canPreview?: boolean;
  highlights?: readonly string[];
}) {
  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-surface p-3">
      <h6 className="text-sm font-bold wrap-anywhere text-navy">{title}</h6>
      {citations.length > 0 && (
        <ul className="mt-2 grid gap-2">
          {[...new Map(citations.map((citation) => [JSON.stringify(citation), citation])).entries()].map(([key, citation]) =>
            <EvidenceSnippet key={key} citation={citation} title={title} canPreview={canPreview} highlights={highlights} />)}
        </ul>
      )}
      {incomplete && <p className="mt-2 text-sm text-slate-600">Some supporting source evidence is unavailable.</p>}
    </section>
  );
}
