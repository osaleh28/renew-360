"use client";

import { useId, useState } from "react";
import type { SafetyCheck } from "@/src/lib/clinical-safety-checks";
import { DocumentEvidence } from "./comparison-evidence";
import type { ComparisonSnapshot } from "./comparison-snapshot";
import { priorityLabels, type ReviewPriority } from "./finding-priority";
import {
  findingReviewLabels, isFindingReviewStatus, isResolvedReview, maxReviewNoteLength, reviewChoicesFor,
  type FindingReviewDetail, type FindingReviewStatus,
} from "./finding-review";

const priorityStyles: Record<ReviewPriority, string> = {
  high: "border-rose-300 bg-rose-50 text-rose-800",
  medium: "border-amber-300 bg-amber-50 text-amber-900",
  routine: "border-slate-300 bg-slate-100 text-slate-700",
};

export function PriorityBadge({ priority }: { priority: ReviewPriority }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-bold tracking-wide uppercase ${priorityStyles[priority]}`}>
      {priorityLabels[priority]}
    </span>
  );
}

export function ReconciliationSummary({ total, high, open, resolved }: { total: number; high: number; open: number; resolved: number }) {
  const tiles = [
    { label: "Items found", value: total, tone: "text-navy" },
    { label: "High priority", value: high, tone: high ? "text-rose-800" : "text-navy" },
    { label: "Still open", value: open, tone: open ? "text-amber-900" : "text-navy" },
    { label: "Resolved", value: resolved, tone: resolved ? "text-teal-900" : "text-navy" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {tiles.map(({ label, value, tone }) => (
        <div key={label} className="rounded-xl border border-slate-200 bg-canvas px-4 py-3">
          <dt className="text-xs font-semibold tracking-wide text-slate-600 uppercase">{label}</dt>
          <dd className={`mt-1 font-display text-3xl font-bold ${tone}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function MatchedConcepts({ matches }: { matches: NonNullable<ComparisonSnapshot["matchedConcepts"]> }) {
  if (!matches.length) return null;
  return (
    <section className="rounded-xl border border-slate-200 bg-canvas p-4 text-sm">
      <h5 className="font-semibold text-navy">Recognized as the same</h5>
      <p className="mt-1 text-slate-700">Different wording for the same condition or medication. These were not counted as differences.</p>
      <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {matches.map(({ category, concept, wording }) => (
          <li key={category + concept} className="text-slate-700">
            <span className="font-semibold text-navy">{concept.charAt(0).toUpperCase() + concept.slice(1)}</span>
            {" · "}{wording[0].join(", ")} <span aria-hidden="true">⇄</span><span className="sr-only">matches</span> {wording[1].join(", ")}
          </li>
        ))}
      </ul>
    </section>
  );
}

const dateTime = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

/** Records the patient's review of a finding or check: status, an optional note, and when it changed. */
export function ReviewControl({ choices, labels, status, detail, onSave }: {
  choices: readonly FindingReviewStatus[];
  labels?: Partial<Record<FindingReviewStatus, string>>;
  status: FindingReviewStatus;
  detail?: FindingReviewDetail;
  onSave: (status: FindingReviewStatus, note?: string) => "saved" | "changed" | "unavailable";
}) {
  const noteId = useId();
  const reviewNote = useId();
  const [feedback, setFeedback] = useState("");
  const [note, setNote] = useState<string>();
  const report = (result: "saved" | "changed" | "unavailable") => setFeedback(result === "saved" ? "Saved in this browser."
    : result === "changed" ? "The saved status changed. Check the current selection and try again."
      : "Could not save in this browser.");
  const options = choices.includes(status) ? choices : [...choices, status];
  const noteValue = note ?? detail?.note ?? "";

  return (
    <div className="mt-3 border-t border-slate-200 pt-3 text-sm">
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <label className="grid gap-1 font-semibold text-navy">
          Your review of this finding
          <select value={status} aria-describedby={reviewNote}
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base font-normal"
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (isFindingReviewStatus(next)) report(onSave(next));
            }}>
            {options.map((choice) => <option key={choice} value={choice}>{labels?.[choice] ?? findingReviewLabels[choice]}</option>)}
          </select>
        </label>
        <form className="grid gap-1" onSubmit={(event) => {
          event.preventDefault();
          report(onSave(status, noteValue));
          setNote(undefined);
        }}>
          <label htmlFor={noteId} className="font-semibold text-navy">Who confirmed it, or a note (optional)</label>
          <div className="flex gap-2">
            <input id={noteId} value={noteValue} maxLength={maxReviewNoteLength} placeholder="For example: Pharmacist at my clinic, Dec 12"
              onChange={(event) => setNote(event.currentTarget.value)}
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base" />
            <button type="submit" disabled={note === undefined}
              className="min-h-11 shrink-0 rounded-lg border border-teal-700 px-3 font-semibold text-teal-900 enabled:hover:bg-teal-50 disabled:opacity-50">
              Save note
            </button>
          </div>
        </form>
      </div>
      <p id={reviewNote} className="mt-2 text-slate-700">
        {isResolvedReview(status) ? <span className="font-semibold text-teal-900">Resolved · </span> : null}
        Reported by you{detail ? ` · Updated ${dateTime.format(detail.updatedAt)}` : ""}. Professional review is still needed.
      </p>
      <p role="status" className="mt-1 font-medium text-navy">{feedback}</p>
    </div>
  );
}

const checkKindLabels: Record<SafetyCheck["kind"], string> = {
  "duplicate-therapy": "Medication safety",
  "result-not-carried-forward": "Lab result",
  "care-gap": "Care gap",
};

export function SafetyChecks({ comparison, reviewOf, saveReview, canPreview }: {
  comparison: ComparisonSnapshot;
  reviewOf: (check: SafetyCheck) => { status: FindingReviewStatus; detail?: FindingReviewDetail; id: string };
  saveReview: (id: string, status: FindingReviewStatus, note?: string) => "saved" | "changed" | "unavailable";
  canPreview: boolean;
}) {
  const headingId = useId();
  const { checks = [], rules = [], rulesVersion, documents } = comparison;
  const nameOf = (id: string) => documents.find((document) => document.id === id)?.name ?? "Record";
  if (!comparison.rules) return null;
  const gaps = rules.filter(({ status }) => status === "gap").length;
  const found = rules.filter(({ status }) => status === "found").length;

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div>
        <h4 id={headingId} className="font-semibold text-navy">Safety Checks</h4>
        <p className="mt-1 text-sm text-slate-700">
          Beyond the differences above, RENEW checked both records for medications that overlap, abnormal results that were not
          carried forward, and care that a condition usually needs.
        </p>
      </div>
      {checks.length === 0 && <p role="status" className="text-sm font-semibold text-navy">No safety checks were triggered.</p>}
      <ul className="grid gap-3">
        {checks.map((check) => {
          const review = reviewOf(check);
          const byDocument = new Map<string, SafetyCheck["evidence"]>();
          for (const evidence of check.evidence) byDocument.set(evidence.documentId, [...byDocument.get(evidence.documentId) ?? [], evidence]);
          return (
            <li key={review.id} className="min-w-0 rounded-xl border border-slate-200 bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wide text-teal-900 uppercase">{checkKindLabels[check.kind]} · Rule {check.ruleId}</p>
                  <h5 className="mt-1 font-semibold text-navy">{check.title}</h5>
                </div>
                <PriorityBadge priority={check.priority} />
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{check.detail}</p>
              <details className="mt-2">
                <summary className="w-fit cursor-pointer rounded-sm py-2 text-sm font-semibold text-teal-800">View source</summary>
                <div className="grid gap-2 md:grid-cols-2">
                  {[...byDocument].map(([documentId, evidence]) => (
                    <DocumentEvidence key={documentId} title={nameOf(documentId)} incomplete={false} canPreview={canPreview}
                      citations={evidence.map((item) => ({ ...item, method: "PDF text" as const }))} />
                  ))}
                </div>
              </details>
              <ReviewControl choices={reviewChoicesFor("check")} status={review.status} detail={review.detail}
                onSave={(status, note) => saveReview(review.id, status, note)} />
            </li>
          );
        })}
      </ul>
      <details className="rounded-xl border border-slate-200 bg-canvas p-4 text-sm">
        <summary className="cursor-pointer font-semibold text-navy">
          Care-gap rules checked: {found} found, {gaps} not found{rulesVersion ? ` · ${rulesVersion}` : ""}
        </summary>
        <ul className="mt-3 grid gap-2">
          {rules.map((rule) => (
            <li key={rule.ruleId} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-slate-200 pt-2">
              <span className="min-w-0 text-slate-700"><span className="font-semibold text-navy">{rule.name}</span> · {rule.summary}</span>
              <span className={`text-xs font-bold tracking-wide uppercase ${rule.status === "gap" ? "text-rose-800" : rule.status === "found" ? "text-teal-900" : "text-slate-500"}`}>
                {rule.status === "gap" ? "Not found" : rule.status === "found" ? "Found" : "Not applicable"}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-slate-600">Rules look for what the uploaded documents mention. Something not found may still exist in another record.</p>
      </details>
    </section>
  );
}
