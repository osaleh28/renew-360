"use client";

import { useId } from "react";
import {
  extractMedicalInformation,
  medicalInformationCategories,
  type ExtractedMedicalItem,
} from "@/src/lib/extract-medical-information";
import type { DocumentTextSection } from "./document-reading";

function ExtractedItem({ item }: { item: ExtractedMedicalItem }) {
  return (
    <details className="rounded-lg border border-slate-200 bg-white p-3">
      <summary className="cursor-pointer rounded-sm text-sm text-navy">
        <span className="font-semibold wrap-anywhere whitespace-pre-wrap">{item.text}</span>
        <span className="mt-1 block text-xs text-slate-600">
          {item.pageNumber === undefined ? "Image source" : "Page " + item.pageNumber} · {item.method}
          {item.allergyStatement && " · Documented allergy statement"}
          {item.reviewReasons.length > 0 && " · Review needed"}
        </span>
      </summary>
      <p className="mt-3 text-xs font-semibold text-navy">Supporting source text</p>
      <blockquote className="mt-1 border-l-2 border-teal-600 pl-3 text-sm wrap-anywhere whitespace-pre-wrap text-slate-700">
        {item.sourceText}
      </blockquote>
      {item.reviewReasons.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-xs leading-relaxed text-slate-700">
          {item.reviewReasons.map((reason) => <li key={reason}>{reason}</li>)}
        </ul>
      )}
    </details>
  );
}

export function StructuredMedicalInformation({ documentId, sections, items, onExtract }: {
  documentId: string;
  sections: readonly DocumentTextSection[];
  items?: readonly ExtractedMedicalItem[];
  onExtract: (items: ExtractedMedicalItem[]) => void;
}) {
  const headingId = useId();

  return (
    <div className="mt-4 border-t border-slate-200 pt-4">
      <button
        type="button"
        onClick={() => onExtract(extractMedicalInformation(documentId, sections))}
        className="min-h-11 rounded-lg bg-teal-800 px-3 text-sm font-semibold text-white hover:bg-teal-900"
      >
        Extract Medical Information
      </button>
      {items !== undefined && (
        <section aria-labelledby={headingId} className="mt-4">
          <h4 id={headingId} className="font-semibold text-navy">Extracted Medical Information</h4>
          <p className="mt-1 text-sm text-slate-600">
            Items come from labeled sections in this document. Review source text for context, especially for OCR.
          </p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {medicalInformationCategories.map(({ id, label }) => {
              const categoryItems = items.filter(({ category }) => category === id);
              return (
                <section key={id} className="min-w-0 rounded-lg border border-slate-200 bg-canvas p-3">
                  <h5 className="text-sm font-semibold text-navy">{label}</h5>
                  {categoryItems.length > 0 ? (
                    <ul className="mt-2 grid gap-2">
                      {categoryItems.map((item) => (
                        <li key={item.sectionIndex + "-" + item.sourceStart}><ExtractedItem item={item} /></li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-slate-600">Not documented or not identified</p>
                  )}
                </section>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
