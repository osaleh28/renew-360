"use client";

import Link from "next/link";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import type { Patient } from "@/src/types/patient";
import { useCareNavigation } from "../careroute/use-care-navigation";
import { useDaysLeft } from "../careroute/use-days-left";
import {
  readHealthInformationSnapshot, saveHealthInformationSnapshot, subscribeToHealthInformationStorage, useDemoResetVersion,
} from "../components/use-health-information-storage";
import { useFindingReviews } from "../handoff-intelligence/use-finding-reviews";
import { getDiscrepancyStatus, isResolvedDiscrepancy } from "../records/record-library";
import { useDiscrepancyReviews, useRecordAnalysis } from "../records/use-record-library";
import { useSavedComparison } from "../handoff-intelligence/use-saved-comparison";
import { getReentryReadiness, readinessStorageKey, readManualReadiness, type ManualReadinessItem } from "./reentry-readiness";

function ProgressRing({ completed, total }: { completed: number; total: number }) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const fraction = total ? completed / total : 0;
  return (
    <svg viewBox="0 0 100 100" className="size-28 shrink-0 -rotate-90" aria-hidden="true">
      <defs>
        <linearGradient id="readiness-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f2d98b" />
          <stop offset="100%" stopColor="#d4af37" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r={radius} fill="none" stroke="var(--color-slate-200)" strokeWidth="9" />
      <circle cx="50" cy="50" r={radius} fill="none" stroke="url(#readiness-ring)" strokeWidth="9" strokeLinecap="round"
        strokeDasharray={`${circumference * fraction} ${circumference}`} className="drop-shadow-[0_0_6px_rgb(212_175_55/0.55)]" />
      <text x="50" y="50" textAnchor="middle" dominantBaseline="central" transform="rotate(90 50 50)"
        className="fill-navy font-display text-[22px] font-bold">{completed}/{total}</text>
    </svg>
  );
}

export function ReentryReadinessCard({ patient }: { patient: Pick<Patient, "patientId" | "medications"> }) {
  const headingId = useId();
  const comparison = useSavedComparison(patient.patientId);
  const { reviews } = useFindingReviews(comparison);
  const { navigation } = useCareNavigation(patient.patientId);
  const { medsafe, reported } = useDaysLeft(patient);
  const key = readinessStorageKey(patient.patientId);
  const raw = useSyncExternalStore(subscribeToHealthInformationStorage, () => readHealthInformationSnapshot(key), () => null);
  const resetVersion = useDemoResetVersion();
  const manual = useMemo(() => readManualReadiness(raw, patient.patientId), [raw, patient.patientId]);
  const [feedback, setFeedback] = useState("");
  const analysis = useRecordAnalysis(patient.patientId);
  const { reviews: discrepancyReviews } = useDiscrepancyReviews(patient.patientId);
  const readiness = useMemo(() => getReentryReadiness({
    comparison, reviews, navigation, manual, daysLeft: { ...reported, ...medsafe },
    library: analysis && {
      discrepancies: analysis.discrepancies,
      isResolved: (id) => isResolvedDiscrepancy(getDiscrepancyStatus(discrepancyReviews, id)),
    },
  }), [comparison, reviews, navigation, manual, reported, medsafe, analysis, discrepancyReviews]);
  const percent = Math.round(readiness.completed / readiness.total * 100);

  function toggle(item: ManualReadinessItem, done: boolean) {
    const result = saveHealthInformationSnapshot(key, {
      version: 1, patientId: patient.patientId, items: { ...manual, [item]: done },
    }, raw, resetVersion);
    setFeedback(result === "saved" ? "" : "Could not save this change in this browser.");
  }

  return (
    <section id="reentry-readiness" aria-labelledby={headingId} className="scroll-mt-4 rounded-2xl border border-slate-200 border-t-4 border-t-teal-600 bg-surface p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center gap-5">
        <ProgressRing completed={readiness.completed} total={readiness.total} />
        <div className="min-w-0 flex-1 basis-64">
          <h2 id={headingId} className="text-xl font-bold tracking-tight text-navy sm:text-2xl">My Reentry Readiness</h2>
          <p className="mt-1 font-display text-3xl font-bold text-teal-900">{percent}%</p>
          <p role="status" className="text-sm text-slate-700">
            {readiness.completed} of {readiness.total} steps complete · {readiness.total - readiness.completed} still to do
          </p>
          <p className="mt-1 text-xs text-slate-600">This shows checklist progress, not a medical safety score.</p>
        </div>
      </div>

      {readiness.highRisk.length > 0 && (
        <div className="mt-5 rounded-xl border border-rose-300 bg-rose-50 p-4">
          <h3 className="text-sm font-bold tracking-wide text-rose-800 uppercase">Needs attention first</h3>
          <p className="mt-1 text-sm text-slate-700">These stay here until you resolve them, whatever your progress.</p>
          <ul className="mt-2 grid gap-1.5 text-sm">
            {readiness.highRisk.map(({ id, title, href }) => (
              <li key={id}>
                <Link href={href} className="font-semibold text-rose-900 underline underline-offset-2 hover:text-navy">{title}</Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ul className="mt-5 grid gap-2 md:grid-cols-2">
        {readiness.items.map((item) => (
          <li key={item.id} className="flex min-w-0 gap-3 rounded-xl border border-slate-200 bg-canvas p-3">
            {item.manual ? (
              <input type="checkbox" checked={item.done} id={`${headingId}-${item.id}`}
                onChange={(event) => toggle(item.manual!, event.currentTarget.checked)}
                className="mt-0.5 size-5 shrink-0 accent-teal-800" />
            ) : (
              <span aria-hidden="true" className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-xs font-bold ${item.done ? "bg-teal-800 text-ink" : "border border-slate-400"}`}>
                {item.done ? "✓" : ""}
              </span>
            )}
            <div className="min-w-0 text-sm">
              {item.manual
                ? <label htmlFor={`${headingId}-${item.id}`} className="font-semibold text-navy">{item.label}</label>
                : <p className="font-semibold text-navy">{item.label}<span className="sr-only">{item.done ? " (done)" : " (not done)"}</span></p>}
              <p className="mt-0.5 text-slate-700">
                {item.detail}{" "}
                {!item.done && item.href && <Link href={item.href} className="font-semibold text-teal-800 underline underline-offset-2">Go</Link>}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">{item.basis}</p>
            </div>
          </li>
        ))}
      </ul>
      {feedback && <p role="alert" className="mt-3 text-sm text-slate-700">{feedback}</p>}
    </section>
  );
}
