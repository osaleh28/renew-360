"use client";

import Link from "next/link";
import { useState } from "react";
import { formatRecordDate } from "@/src/lib/record-analysis";
import { cardClass, linkClass } from "./record-ui";
import { removeLibraryDocument } from "./record-library";
import { useRecordAnalysis, useRecordLibrary } from "./use-record-library";

const addedFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

/** The documents saved in this browser, with what RENEW found in each. */
export function RecordLibraryPanel({ patientId }: { patientId: string }) {
  const { library, update } = useRecordLibrary(patientId);
  const analysis = useRecordAnalysis(patientId);
  const [message, setMessage] = useState("");
  const documents = [...(library?.documents ?? [])].sort((a, b) => b.addedAt - a.addedAt);

  function remove(id: string, title: string) {
    const result = update((current) => removeLibraryDocument(current, id));
    setMessage(result === "saved" ? `${title} was removed from your records.` : "Could not remove that record in this browser.");
  }

  return (
    <section id="my-documents" aria-labelledby="my-documents-heading" className={cardClass}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="my-documents-heading" className="text-xl font-bold text-navy sm:text-2xl">My Saved Records</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-700">
            Every document you read here is added automatically. RENEW keeps the extracted text in this browser, not the original file.
            To take one out, press <span className="font-semibold">Remove</span> next to it.
          </p>
        </div>
      </div>
      <p role="status" className="mt-2 text-sm text-slate-700">{message}</p>

      {documents.length === 0 ? (
        <div className="mt-2 rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-700">
          <p>No saved records yet. Choose files above to add them.</p>
        </div>
      ) : (
        <>
          <ul className="mt-3 grid gap-3">
            {documents.map((document) => {
              const analyzed = analysis?.records.find(({ id }) => id === document.id);
              const count = (category: string) => analyzed?.items.filter((item) => item.category === category).length ?? 0;
              const summary = [
                `${count("medications")} medications`, `${count("conditions")} diagnoses`, `${count("allergies")} allergies`,
                `${analyzed?.labs.length ?? 0} lab results`, `${count("follow-up")} follow-up notes`,
              ].join(" · ");
              const title = analyzed?.title ?? document.name;
              return (
                <li key={document.id} className="min-w-0 rounded-xl border border-slate-200 bg-canvas p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 basis-60">
                      <h3 className="font-semibold wrap-anywhere text-navy">{title}</h3>
                      <p className="mt-0.5 text-sm text-slate-600">
                        {analyzed?.date ? `Dated ${formatRecordDate(analyzed.date)}` : (
                          <span className="font-semibold text-amber-900">
                            Date not found · <Link href="/my-health#undated-records" className="underline underline-offset-2">Add the date</Link>
                          </span>
                        )}
                        {" · "}{document.source === "sample" ? "Sample record (fictional)" : `Uploaded ${addedFormat.format(document.addedAt)}`}
                      </p>
                      <p className="mt-1 text-sm text-slate-700">{summary}</p>
                    </div>
                    <button type="button" onClick={() => remove(document.id, title)} aria-label={`Remove ${title} from my records`}
                      className="min-h-11 rounded-lg border border-teal-200 bg-surface px-3 text-sm font-semibold text-teal-800 hover:bg-teal-50">
                      Remove
                    </button>
                  </div>
                  <details className="mt-2">
                    <summary className="w-fit cursor-pointer py-1 text-sm font-semibold text-teal-800">Show the text RENEW read</summary>
                    <pre className="mt-2 max-h-72 overflow-auto rounded-lg border border-slate-200 bg-surface p-3 text-xs whitespace-pre-wrap text-navy">
                      {document.sections.map(({ text }) => text).join("\n\n")}
                    </pre>
                  </details>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <Link href="/my-discrepancies" className={linkClass}>Review discrepancies</Link>
            <Link href="/my-health" className={linkClass}>See my health timeline</Link>
          </p>
        </>
      )}
    </section>
  );
}
