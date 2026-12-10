"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { formatRecordDate, type Discrepancy, type RecordSource } from "@/src/lib/record-analysis";
import { PriorityBadge } from "../handoff-intelligence/reconciliation-panel";
import {
  addLibraryDocuments, discrepancyStatusLabels, isDiscrepancyStatus, maxDiscrepancyNoteLength, sampleLibraryDocuments,
  type DiscrepancyReview, type DiscrepancyStatus,
} from "./record-library";
import { useRecordLibrary } from "./use-record-library";

export const cardClass = "rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm sm:p-6";
export const buttonClass = "inline-flex min-h-11 items-center justify-center rounded-lg bg-teal-800 px-4 text-sm font-semibold text-ink hover:bg-teal-900 disabled:opacity-60";
export const secondaryButtonClass = "inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-navy hover:border-teal-700 hover:text-teal-900";
export const linkClass = "font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-950";

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">{title}</h1>
      {children && <div className="mt-2 max-w-3xl text-base leading-relaxed text-slate-700">{children}</div>}
    </div>
  );
}

export function LoadSampleRecordsButton({ patientId, label = "Load sample patient records" }: { patientId: string; label?: string }) {
  const { update } = useRecordLibrary(patientId);
  const [message, setMessage] = useState("");
  return (
    <div>
      <button type="button" className={secondaryButtonClass} onClick={() => {
        const result = update((library) => addLibraryDocuments(library, sampleLibraryDocuments(Date.now())));
        setMessage(result === "saved" ? "Six fictional sample records were added." : "Could not add the sample records in this browser.");
      }}>
        {label}
      </button>
      <p role="status" className="mt-2 text-sm text-slate-700">{message}</p>
    </div>
  );
}

export function RecordsEmptyState({ patientId, what }: { patientId: string; what: string }) {
  return (
    <section className={cardClass}>
      <h2 className="text-xl font-bold text-navy">No records yet</h2>
      <p className="mt-2 max-w-2xl text-slate-700">
        Upload your medical documents to see {what}. To explore RENEW first, load the fictional sample patient, Marcus, whose
        records from a facility and a community clinic do not agree.
      </p>
      <div className="mt-4 flex flex-wrap items-start gap-3">
        <Link href="/handoff-intelligence" className={buttonClass}>Upload documents</Link>
        <LoadSampleRecordsButton patientId={patientId} />
      </div>
    </section>
  );
}

export function SourceExcerpts({ sources }: { sources: readonly RecordSource[] }) {
  return (
    <ul className="grid gap-2 md:grid-cols-2">
      {sources.map((source, index) => (
        <li key={index} className="min-w-0 rounded-lg border border-slate-200 bg-canvas p-3">
          <p className="text-xs font-semibold text-slate-700">
            {source.documentName} · {formatRecordDate(source.date)}{source.pageNumber ? ` · Page ${source.pageNumber}` : ""}
          </p>
          <blockquote className="mt-1.5 border-l-2 border-teal-600 pl-3 text-sm wrap-anywhere whitespace-pre-wrap text-navy">{source.sourceText}</blockquote>
        </li>
      ))}
    </ul>
  );
}

const statusTone: Record<DiscrepancyStatus, string> = {
  open: "text-amber-900",
  "awaiting-clarification": "text-amber-900",
  discussed: "text-teal-900",
  "resolved-confirmed": "text-teal-900",
};

export function DiscrepancyStatusText({ status }: { status: DiscrepancyStatus }) {
  return <span className={`text-xs font-bold tracking-wide uppercase ${statusTone[status]}`}>{discrepancyStatusLabels[status]}</span>;
}

const timestamp = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

type SaveResult = "saved" | "changed" | "unavailable" | "needs-note";

export function DiscrepancyStatusControl({ review, onSave }: {
  review?: DiscrepancyReview;
  onSave: (status: DiscrepancyStatus, note?: string) => SaveResult;
}) {
  const noteId = useId();
  const [note, setNote] = useState<string>();
  /** Set while the patient has chosen "resolved" but has not yet said who confirmed it. */
  const [resolving, setResolving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const saved = review?.status ?? "open";
  const status = resolving ? "resolved-confirmed" : saved;
  const noteValue = note ?? review?.note ?? "";
  const needsNote = status === "resolved-confirmed";
  const report = (result: SaveResult) => setFeedback(result === "saved" ? "Saved."
    : result === "needs-note" ? "Add who confirmed it before marking this resolved."
      : result === "changed" ? "This changed in another tab. Try again." : "Could not save in this browser.");

  return (
    <div className="mt-3 grid gap-3 border-t border-slate-200 pt-3 text-sm md:grid-cols-2">
      <label className="grid gap-1 font-semibold text-navy">
        Status
        <select value={status} onChange={(event) => {
          const next = event.currentTarget.value;
          if (!isDiscrepancyStatus(next)) return;
          if (next === "resolved-confirmed") {
            // Resolving needs a note first; nothing is saved until the patient adds one.
            setResolving(true);
            setFeedback("");
            requestAnimationFrame(() => document.getElementById(noteId)?.focus());
            return;
          }
          setResolving(false);
          report(onSave(next));
        }} className="min-h-11 rounded-lg border border-slate-300 bg-surface px-3 text-base font-normal">
          {Object.entries(discrepancyStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <form className="grid gap-1" onSubmit={(event) => {
        event.preventDefault();
        if (needsNote && !noteValue.trim()) {
          report("needs-note");
          return;
        }
        const result = onSave(status, noteValue);
        report(result);
        if (result === "saved") {
          setNote(undefined);
          setResolving(false);
        }
      }}>
        <label htmlFor={noteId} className="font-semibold text-navy">
          {needsNote ? "Who confirmed it? (required)" : "Who confirmed it, or a note"}
        </label>
        <div className="flex gap-2">
          <input id={noteId} value={noteValue} maxLength={maxDiscrepancyNoteLength} required={needsNote}
            aria-invalid={resolving && !noteValue.trim() ? true : undefined}
            placeholder="For example: Dr. Ortiz said 20 mg is correct"
            onChange={(event) => setNote(event.currentTarget.value)}
            className={`min-h-11 min-w-0 flex-1 rounded-lg border bg-surface px-3 text-base ${resolving ? "border-teal-700 ring-1 ring-teal-700" : "border-slate-300"}`} />
          <button type="submit" disabled={resolving ? !noteValue.trim() : note === undefined}
            className="min-h-11 rounded-lg border border-teal-700 px-3 font-semibold text-teal-900 disabled:opacity-50">
            {resolving ? "Mark resolved" : "Save"}
          </button>
        </div>
        {resolving && (
          <button type="button" onClick={() => { setResolving(false); setNote(undefined); setFeedback(""); }}
            className="w-fit py-1 text-sm font-semibold text-teal-800 underline underline-offset-2">
            Cancel
          </button>
        )}
      </form>
      <p className="text-xs text-slate-600 md:col-span-2">
        {resolving ? "Add who confirmed the correct information, then choose Mark resolved. " : ""}
        Reported by you{review ? ` · Updated ${timestamp.format(review.updatedAt)}` : ""}. Mark it resolved only after a healthcare
        professional confirms the correct information. <span role="status" className="font-semibold text-navy">{feedback}</span>
      </p>
    </div>
  );
}

export function DiscrepancyCard({ discrepancy, review, onSave, typeLabel, categoryLabel }: {
  discrepancy: Discrepancy;
  review?: DiscrepancyReview;
  onSave: (status: DiscrepancyStatus, note?: string) => SaveResult;
  typeLabel: string;
  categoryLabel: string;
}) {
  return (
    <li id={discrepancy.id} className="min-w-0 scroll-mt-4 rounded-2xl border border-slate-200 bg-surface p-4 shadow-sm target:border-teal-700 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-teal-900 uppercase">{categoryLabel} · {typeLabel}</p>
          <h3 className="mt-1 text-lg font-semibold text-navy">{discrepancy.title}</h3>
        </div>
        <div className="flex items-center gap-2">
          <DiscrepancyStatusText status={review?.status ?? "open"} />
          <PriorityBadge priority={discrepancy.priority} />
        </div>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-slate-700">{discrepancy.explanation}</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="rounded-lg bg-canvas p-3 text-sm">
          <p className="font-semibold text-navy">Why it may matter</p>
          <p className="mt-1 text-slate-700">{discrepancy.whyItMatters}</p>
        </div>
        <div className="rounded-lg bg-canvas p-3 text-sm">
          <p className="font-semibold text-navy">Questions to ask a healthcare professional</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-700">
            {discrepancy.questions.map((question) => <li key={question}>{question}</li>)}
          </ul>
        </div>
      </div>
      <details className="mt-3">
        <summary className="w-fit cursor-pointer py-2 text-sm font-semibold text-teal-800">Original source{discrepancy.sources.length === 1 ? "" : "s"}</summary>
        <SourceExcerpts sources={discrepancy.sources} />
      </details>
      <DiscrepancyStatusControl review={review} onSave={onSave} />
    </li>
  );
}
