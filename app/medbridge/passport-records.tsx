"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { Patient } from "@/src/types/patient";
import { usePatientProfile } from "../components/use-patient-profile";
import { useDiscrepancyReviews, useRecordAnalysis } from "../records/use-record-library";
import { listStatusText } from "../components/list-status";
import type { HealthSummaryData } from "./medbridge-data";
import { useNextVisit } from "../visit-prep/use-next-visit";
import { buildPassportHtml, buildPassportSections, passportVerificationLabels, type PassportVerification } from "./passport-data";

const tagStyles: Record<PassportVerification, string> = {
  confirmed: "border-teal-700 bg-teal-50 text-teal-900",
  unresolved: "border-amber-300 bg-amber-50 text-amber-900",
  "from-records": "border-slate-300 text-slate-700",
};

export function enteredInformation(data: HealthSummaryData | undefined) {
  if (!data) return [];
  const { healthInformation } = data;
  const { allergies } = healthInformation;
  const orStatus = (items: string[], status: string | undefined) => items.length ? items : status ? [status] : [];
  return [
    {
      title: "Medications",
      items: orStatus(healthInformation.medications.map(({ name, strength, frequency }) => [name, strength, frequency].filter(Boolean).join(" ")),
        listStatusText(healthInformation.medicationsStatus, "No medications")),
    },
    { title: "Conditions", items: orStatus(healthInformation.conditions, listStatusText(healthInformation.conditionsStatus, "No medical conditions")) },
    {
      title: "Allergies",
      items: orStatus(allergies.entries.map(({ allergen, reaction }) => reaction ? `${allergen} (${reaction})` : allergen),
        listStatusText(allergies.none ? "none" : allergies.unknown ? "unknown" : undefined, "No known allergies")),
    },
  ];
}

export function PassportRecords({ patient, data }: { patient: Patient; data?: HealthSummaryData }) {
  const analysis = useRecordAnalysis(patient.patientId);
  const { reviews } = useDiscrepancyReviews(patient.patientId);
  const { profile } = usePatientProfile(patient.patientId);
  const nextVisit = useNextVisit(patient.patientId);
  const sections = useMemo(() => analysis ? buildPassportSections(analysis, reviews) : [], [analysis, reviews]);
  const unresolved = sections.flatMap(({ entries }) => entries).filter(({ verification }) => verification === "unresolved").length;

  function download() {
    const today = new Date();
    const html = buildPassportHtml(profile.name, sections, enteredInformation(data),
      new Intl.DateTimeFormat("en-US", { dateStyle: "long" }).format(today), nextVisit);
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `health-passport-${today.toISOString().slice(0, 10)}.html`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section aria-labelledby="passport-records-heading" className="summary-section space-y-3 rounded-2xl border border-slate-200 bg-surface p-5 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="passport-records-heading" className="text-2xl font-bold text-navy">From My Records</h2>
        {sections.length > 0 && (
          <button type="button" data-summary-screen-only onClick={download}
            className="min-h-11 rounded-lg border border-teal-700 px-4 text-sm font-semibold text-teal-900 hover:bg-teal-50">
            Download passport
          </button>
        )}
      </div>
      {analysis ? (
        <>
          <p className="text-sm text-slate-700">
            Each item shows whether it was <strong>confirmed with your care team</strong>, is <strong>unresolved</strong> because your
            records disagree{unresolved ? ` (${unresolved} item${unresolved === 1 ? "" : "s"})` : ""}, or simply came from your records.
            Mark discrepancies resolved in <Link href="/my-discrepancies" className="font-semibold text-teal-800 underline">My Discrepancies</Link> after a professional confirms them.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {sections.map(({ title, entries }) => (
              <div key={title} className="summary-item min-w-0">
                <h3 className="font-semibold text-navy">{title}</h3>
                <ul className="mt-1 grid gap-2">
                  {entries.map((entry) => (
                    <li key={`${entry.label}-${entry.detail}`} className="rounded-lg border border-slate-200 bg-canvas p-3 text-sm">
                      <p className="text-navy"><span className="font-semibold">{entry.label}</span>{entry.detail ? ` ${entry.detail}` : ""}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-2">
                        <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${tagStyles[entry.verification]}`}>{passportVerificationLabels[entry.verification]}</span>
                        <span className="text-xs text-slate-600">{entry.source}</span>
                      </p>
                      {entry.note && <p className="mt-1 text-xs text-slate-700">{entry.note}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div data-summary-screen-only className="space-y-3">
          <p className="text-sm text-slate-700">
            <Link href="/my-documents" className="font-semibold text-teal-800 underline">Upload your documents</Link> to include what they say, with conflicts clearly marked.
          </p>
        </div>
      )}
    </section>
  );
}
