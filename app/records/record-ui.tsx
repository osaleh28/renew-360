"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { formatRecordDate, type Discrepancy, type RecordSource } from "@/src/lib/record-analysis";
import { yourListDocumentId } from "@/src/lib/your-list-check";
import { PriorityBadge } from "../handoff-intelligence/reconciliation-panel";
import {
  discrepancyStatusLabels, isDiscrepancyStatus, maxDiscrepancyNoteLength, type DiscrepancyReview, type DiscrepancyStatus,
} from "./record-library";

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

export function RecordsEmptyState({ what }: { what: string }) {
  return (
    <section className={cardClass}>
      <h2 className="text-xl font-bold text-navy">No records yet</h2>
      <p className="mt-2 max-w-2xl text-slate-700">
        Upload your medical documents to see {what}.
      </p>
      <div className="mt-4">
        <Link href="/my-documents" className={buttonClass}>Upload documents</Link>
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
            {source.documentName}{source.documentId === yourListDocumentId ? "" : ` · ${formatRecordDate(source.date)}`}{source.pageNumber ? ` · Page ${source.pageNumber}` : ""}
          </p>
          <blockquote className="mt-1.5 border-l-2 border-teal-600 pl-3 text-sm wrap-anywhere whitespace-pre-wrap text-navy">{source.sourceText}</blockquote>
        </li>
      ))}
    </ul>
  );
}

const statusTone: Record<DiscrepancyStatus, string> = {
  open: "text-amber-900",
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
    : result === "needs-note" ? "Add who confirmed it or a note before marking this resolved."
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
          {needsNote ? "Who confirmed it, or a note (required)" : "Who confirmed it, or a note"}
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
        {resolving ? "To resolve it, add who confirmed it or a note, then choose Mark resolved. Choosing Resolved alone does not save it. " : ""}
        Reported by you{review ? ` · Updated ${timestamp.format(review.updatedAt)}` : ""}. Mark it resolved only after a healthcare
        professional confirms the correct information. <span role="status" className="font-semibold text-navy">{feedback}</span>
      </p>
    </div>
  );
}

/** Splits a record line into a name and the value to show large: "Lisinopril 20 mg once daily" gives Lisinopril, 20 mg, once daily. */
export function splitSourceLine(sourceText: string) {
  const text = sourceText.trim().replace(/^[-•*]\s*/, "");
  const dose = /(\d+(?:\.\d+)?\s*(?:mcg|mg|g|ml|units?|%)(?:\s*\/\s*\d+(?:\.\d+)?\s*(?:mcg|mg|ml))?)(?![\w])/i.exec(text);
  if (dose && dose.index > 0) {
    return { name: text.slice(0, dose.index).replace(/[\s:,(-]+$/, ""), value: dose[1], rest: text.slice(dose.index + dose[0].length).replace(/^[\s,)]+/, "") };
  }
  const colon = text.indexOf(":");
  if (colon > 0 && colon < 40 && text.length - colon < 60) return { name: text.slice(0, colon), value: text.slice(colon + 1).trim(), rest: "" };
  return text.length <= 40 ? { name: "", value: text, rest: "" } : { name: "", value: "", rest: text };
}

const labFlags: Record<string, string> = { "(H)": "High", "(L)": "Low" };

function SourceBox({ source }: { source: RecordSource }) {
  const { name, value, rest: raw } = splitSourceLine(source.sourceText);
  const rest = labFlags[raw.toUpperCase()] ?? raw;
  const mine = source.documentId === yourListDocumentId;
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4">
      <p className="text-sm text-slate-600">{source.documentName}</p>
      {name && <p className="mt-1 wrap-anywhere text-navy">{name}</p>}
      {value && <p className="mt-1 font-display text-2xl font-bold wrap-anywhere text-navy">{value}</p>}
      {rest && <p className={`mt-1 wrap-anywhere ${value ? "text-sm text-slate-700" : "text-navy"}`}>{rest}</p>}
      <p className="mt-3 text-sm text-slate-600">
        {mine ? "What you entered on Home" : formatRecordDate(source.date)}{source.pageNumber ? ` · Page ${source.pageNumber}` : ""}
      </p>
    </div>
  );
}

function CopyQuestions({ questions }: { questions: readonly string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" onClick={() => {
      void navigator.clipboard?.writeText(questions.join("\n")).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }, () => setCopied(false));
    }} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-slate-300 bg-surface text-sm font-semibold text-navy hover:border-teal-700">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4">
        <rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
      </svg>
      <span role="status">{copied ? "Copied" : questions.length === 1 ? "Copy question" : "Copy questions"}</span>
    </button>
  );
}

export function DiscrepancyCard({ discrepancy, review, onSave, typeLabel, categoryLabel }: {
  discrepancy: Discrepancy;
  review?: DiscrepancyReview;
  onSave: (status: DiscrepancyStatus, note?: string) => SaveResult;
  typeLabel: string;
  categoryLabel: string;
}) {
  const resolved = review?.status === "resolved-confirmed";
  return (
    <li id={discrepancy.id} className="min-w-0 scroll-mt-4 rounded-2xl border border-slate-200 bg-surface p-4 shadow-sm target:border-teal-700 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-sm font-medium ${resolved ? "bg-teal-50 text-teal-900" : "bg-orange-50 text-orange-800"}`}>
          {resolved ? "Clarified" : "Needs clarification"}
        </span>
        <PriorityBadge priority={discrepancy.priority} />
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-sm text-slate-700">{categoryLabel} · {typeLabel}</span>
      </div>
      <h3 className="mt-3 text-lg font-bold text-navy">{discrepancy.title}</h3>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {discrepancy.sources.map((source, index) => <SourceBox key={index} source={source} />)}
      </div>

      <h4 className="mt-5 font-bold text-navy">What does this mean?</h4>
      <p className="mt-1 leading-relaxed text-slate-800">{discrepancy.explanation}</p>
      <p className="mt-2 leading-relaxed text-slate-700">{discrepancy.whyItMatters}</p>

      <div className="mt-4 rounded-xl bg-canvas p-4">
        <h4 className="font-bold text-navy">{discrepancy.questions.length === 1 ? "Question" : "Questions"} to ask your healthcare provider</h4>
        <ul className={`mt-1 space-y-1 leading-relaxed text-navy ${discrepancy.questions.length > 1 ? "list-disc pl-5" : ""}`}>
          {discrepancy.questions.map((question) => <li key={question}>{question}</li>)}
        </ul>
        <CopyQuestions questions={discrepancy.questions} />
      </div>
      <p className="mt-3 text-sm text-slate-600">
        {discrepancy.category === "medications" ? "Do not change a medicine or its dose based only on these findings." : "Confirm with a healthcare professional before acting on these findings."}
      </p>

      <DiscrepancyStatusControl review={review} onSave={onSave} />
    </li>
  );
}
