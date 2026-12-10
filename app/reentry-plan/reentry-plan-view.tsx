"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { formatRecordDate } from "@/src/lib/record-analysis";
import type { Patient } from "@/src/types/patient";
import { readHealthInformationSnapshot, subscribeToHealthInformationStorage } from "../components/use-health-information-storage";
import { PriorityBadge } from "../handoff-intelligence/reconciliation-panel";
import { ReentryReadinessCard } from "../readiness/reentry-readiness-card";
import { cardClass, linkClass, LoadSampleRecordsButton, PageHeading } from "../records/record-ui";
import { useRecordAnalysis } from "../records/use-record-library";
import { readVisitPreparation, visitPrepStorageKey } from "../visit-prep/visit-prep-data";

export function ReentryPlanView({ patient }: { patient: Patient }) {
  const analysis = useRecordAnalysis(patient.patientId);
  const key = visitPrepStorageKey(patient.patientId);
  const raw = useSyncExternalStore(subscribeToHealthInformationStorage, () => readHealthInformationSnapshot(key), () => null);
  const preparation = useMemo(() => readVisitPreparation(raw, patient.patientId), [raw, patient.patientId]);
  const { appointment } = preparation;

  const followUps = analysis?.records.flatMap((record) => record.items.filter(({ category }) => category === "follow-up")
    .map((item) => ({ text: item.text, record: record.title, date: record.date }))) ?? [];
  const appointments = analysis?.profile.details.filter(({ category }) => category === "appointments") ?? [];

  return (
    <div className="space-y-6">
      <PageHeading title="My Reentry Plan">
        <p>Your health tasks for the weeks after release, in one place. Mark tasks done as you finish them; progress is saved in this browser.</p>
      </PageHeading>

      <ReentryReadinessCard patient={patient} />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={cardClass} aria-labelledby="plan-appointments">
          <h2 id="plan-appointments" className="text-xl font-bold text-navy">Appointments and follow-up</h2>
          <ul className="mt-3 grid gap-3">
            {appointment.date || appointment.provider ? (
              <li className="rounded-xl border border-teal-700 bg-teal-50 p-3">
                <p className="font-semibold text-navy">Your next appointment{appointment.date ? `: ${formatRecordDate(appointment.date)}` : ""}</p>
                <p className="text-sm text-slate-700">{[appointment.provider, appointment.reason].filter(Boolean).join(" · ") || "Details not entered"}</p>
                <Link href="/visit-prep" className={`${linkClass} text-sm`}>Prepare questions</Link>
              </li>
            ) : (
              <li className="rounded-xl border border-dashed border-slate-300 p-3 text-sm text-slate-700">
                No appointment saved yet. <Link href="/careroute#care-route" className={linkClass}>Find a clinic</Link>, then add the date in{" "}
                <Link href="/visit-prep" className={linkClass}>Doctor Visit Prep</Link>.
              </li>
            )}
            {appointments.map((detail) => (
              <li key={`${detail.documentId}-${detail.text}`} className="rounded-xl border border-slate-200 p-3 text-sm">
                <p className="text-navy">{detail.text}</p>
                <p className="text-slate-600">From {detail.documentName}, {formatRecordDate(detail.date)}</p>
              </li>
            ))}
            {followUps.slice(-4).map((item) => (
              <li key={`${item.record}-${item.text}`} className="rounded-xl border border-slate-200 p-3 text-sm">
                <p className="text-navy">&ldquo;{item.text}&rdquo;</p>
                <p className="text-slate-600">Instruction in {item.record}, {formatRecordDate(item.date)}</p>
              </li>
            ))}
          </ul>
          {!analysis && (
            <div className="mt-4">
              <p className="mb-2 text-sm text-slate-700">Add records to see the follow-up instructions they contain.</p>
              <LoadSampleRecordsButton patientId={patient.patientId} />
            </div>
          )}
        </section>

        <section className={cardClass} aria-labelledby="plan-needs">
          <h2 id="plan-needs" className="text-xl font-bold text-navy">What your records leave open</h2>
          {analysis ? (
            <ul className="mt-3 grid gap-3">
              {[...analysis.careGaps.map((gap) => ({ id: gap.ruleId, title: gap.title, priority: gap.priority, href: "/whats-missing" })),
                ...analysis.transitionNeeds.map((need) => ({ id: need.id, title: need.title, priority: need.priority, href: need.action.href }))]
                .map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3">
                    <Link href={item.href} className={`${linkClass} text-sm`}>{item.title}</Link>
                    <PriorityBadge priority={item.priority} />
                  </li>
                ))}
              {!analysis.careGaps.length && !analysis.transitionNeeds.length && <li className="text-sm text-slate-700">No open items found in your records.</li>}
            </ul>
          ) : <p className="mt-3 text-sm text-slate-700">Add records to see what they leave open.</p>}
          <p className="mt-4 text-sm"><Link href="/whats-missing" className={linkClass}>See everything in What&apos;s Missing?</Link></p>
        </section>
      </div>
    </div>
  );
}
