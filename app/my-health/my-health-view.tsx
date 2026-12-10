"use client";

import Link from "next/link";
import { useId, type ReactNode } from "react";
import { formatRecordDate, type LabTrend, type ProfileEntry } from "@/src/lib/record-analysis";
import { recordDetailLabels, type RecordDetailCategory } from "@/src/lib/record-details";
import type { Patient } from "@/src/types/patient";
import { updateLibraryDocument } from "../records/record-library";
import { cardClass, linkClass, PageHeading, RecordsEmptyState } from "../records/record-ui";
import { TimelineList } from "../records/timeline-list";
import { useRecordAnalysis, useRecordLibrary } from "../records/use-record-library";

function Section({ title, description, children, id }: { title: string; description?: string; children: ReactNode; id?: string }) {
  const headingId = useId();
  return (
    <section id={id} aria-labelledby={headingId} className={`${cardClass} scroll-mt-4`}>
      <h2 id={headingId} className="text-xl font-bold text-navy">{title}</h2>
      {description && <p className="mt-1 text-sm text-slate-700">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ProfileList({ entries, empty }: { entries: readonly ProfileEntry[]; empty: string }) {
  if (!entries.length) return <p className="text-sm text-slate-700">{empty}</p>;
  return (
    <ul className="grid gap-2">
      {entries.map((entry) => (
        <li key={entry.key} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-200 bg-canvas p-3">
          <div className="min-w-0">
            <p className="font-semibold text-navy">{entry.label}{entry.detail ? <span className="font-normal text-slate-700"> · {entry.detail}</span> : null}</p>
            <p className="mt-0.5 text-xs text-slate-600">
              Last documented in {entry.last.documentName} ({formatRecordDate(entry.last.date)})
              {entry.firstSeen ? ` · first seen ${formatRecordDate(entry.firstSeen)}` : ""}
            </p>
          </div>
          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${entry.status === "in-latest" ? "border-teal-300 text-teal-900" : "border-amber-300 bg-amber-50 text-amber-900"}`}>
            {entry.status === "in-latest" ? "In most recent list" : "Not in most recent list"}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${max === min ? 15 : 28 - ((value - min) / (max - min)) * 26}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" className="h-8 w-28" aria-hidden="true" preserveAspectRatio="none">
      <polyline points={points} fill="none" stroke="var(--color-gold)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function LabTrends({ trends }: { trends: readonly LabTrend[] }) {
  if (!trends.length) return <p className="text-sm text-slate-700">No lab results or vital signs were found in your records.</p>;
  return (
    <ul className="grid gap-3 lg:grid-cols-2">
      {trends.map((trend) => (
        <li key={trend.lab} className="rounded-xl border border-slate-200 bg-canvas p-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-navy">{trend.label}</p>
              {trend.typicalRange && <p className="text-xs text-slate-600">Typical: {trend.typicalRange}</p>}
            </div>
            <Sparkline values={trend.results.map(({ value }) => Number.parseFloat(value)).filter(Number.isFinite)} />
          </div>
          <table className="mt-2 w-full text-sm">
            <thead className="sr-only"><tr><th>Date</th><th>Result</th><th>Source</th></tr></thead>
            <tbody>
              {trend.results.map((result, index) => (
                <tr key={index} className="border-t border-slate-200">
                  <td className="py-1.5 pr-2 text-slate-700">{formatRecordDate(result.date)}</td>
                  <td className={`py-1.5 pr-2 font-semibold ${result.status === "high" || result.status === "low" || result.status === "flagged" ? "text-rose-800" : "text-navy"}`}>
                    {result.value}{result.status === "high" ? " ↑" : result.status === "low" ? " ↓" : ""}
                  </td>
                  <td className="py-1.5 text-xs text-slate-600">{result.documentName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </li>
      ))}
    </ul>
  );
}

const detailOrder: RecordDetailCategory[] = ["surgical-history", "immunizations", "providers", "appointments", "treatment-plan"];

export function MyHealthView({ patient }: { patient: Patient }) {
  const analysis = useRecordAnalysis(patient.patientId);
  const { update } = useRecordLibrary(patient.patientId);

  if (!analysis) {
    return (
      <div className="space-y-6">
        <PageHeading title="My Health" />
        <RecordsEmptyState patientId={patient.patientId} what="your medical profile and timeline" />
      </div>
    );
  }
  const { profile } = analysis;
  const details = new Map<RecordDetailCategory, typeof profile.details>();
  for (const detail of profile.details) {
    const key = detail.text.toLowerCase();
    const list = details.get(detail.category) ?? [];
    if (!list.some((existing) => existing.text.toLowerCase() === key)) list.push(detail);
    details.set(detail.category, list);
  }
  const openAllergyConflict = profile.noKnownAllergies && profile.allergies.length > 0;

  return (
    <div className="space-y-6">
      <PageHeading title="My Health">
        <p>
          Built automatically from your {analysis.records.length} records. Each entry shows where it was last documented. Entries
          marked &ldquo;Not in most recent list&rdquo; may still be current: ask your care team.
        </p>
      </PageHeading>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Medications" description="From the medication lists in your records.">
          <ProfileList entries={profile.medications} empty="No medications were found in your records." />
        </Section>
        <Section title="Conditions" description="Diagnoses and medical problems in your records.">
          <ProfileList entries={profile.conditions} empty="No conditions were found in your records." />
        </Section>
      </div>

      <Section title="Allergies">
        {profile.allergies.length === 0 && !profile.noKnownAllergies && <p className="text-sm text-slate-700">No allergy information was found.</p>}
        <ProfileList entries={profile.allergies} empty={profile.noKnownAllergies ? `Your records say "No Known Allergies".` : ""} />
        {openAllergyConflict && (
          <p className="mt-3 rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900">
            {profile.noKnownAllergies!.documentName} records &ldquo;{profile.noKnownAllergies!.sourceText.replace(/^.*?:\s*/, "")}&rdquo;, which conflicts with the
            allergy above. <Link href="/discrepancies" className={linkClass}>Review in My Discrepancies</Link>
          </p>
        )}
      </Section>

      <Section title="Lab results and vital signs" description="Results in order over time. Arrows mark values flagged high or low.">
        <LabTrends trends={analysis.labTrends} />
      </Section>

      <Section title="Medical history, providers, and plans">
        {details.size === 0 ? <p className="text-sm text-slate-700">No surgical history, immunizations, providers, or plans were found.</p> : (
          <dl className="grid gap-4 md:grid-cols-2">
            {detailOrder.filter((category) => details.has(category)).map((category) => (
              <div key={category}>
                <dt className="font-semibold text-navy">{recordDetailLabels[category]}</dt>
                <dd>
                  <ul className="mt-1 grid gap-1 text-sm text-slate-700">
                    {details.get(category)!.map((detail, index) => (
                      <li key={index}>{detail.text} <span className="text-xs text-slate-500">· {detail.documentName}, {formatRecordDate(detail.date)}</span></li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </Section>

      <Section id="timeline" title="My health timeline" description="Your records in date order, and what changed between them. You can correct a date if it was read wrong.">
        <TimelineList entries={analysis.timeline} onDateChange={(id, date) => update((library) => updateLibraryDocument(library, id, { date: date || undefined }))} />
      </Section>
    </div>
  );
}
