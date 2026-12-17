"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { Patient } from "../../src/types/patient";
import { readHealthInformationSnapshot, subscribeToHealthInformationStorage } from "../components/use-health-information-storage.ts";
import { readHealthSummary, type HealthSummaryData } from "./medbridge-data.ts";
import { HealthInformationSummary } from "./health-information-summary.tsx";
import { PassportRecords } from "./passport-records.tsx";
import { NextVisitSection } from "./next-visit-section.tsx";
import { checkYourList } from "../../src/lib/your-list-check.ts";
import { useRecordsOnlyAnalysis } from "../records/use-record-library.ts";

const sectionClass = "space-y-3 rounded-2xl border border-slate-200 bg-surface p-5 sm:p-8";
const linkClass = "inline-flex min-h-11 items-center rounded-sm py-2 text-sm font-semibold text-teal-800 underline underline-offset-2";

export function MedBridgeWorkflow({ patient }: { patient?: Patient }) {
  const snapshot = useSyncExternalStore(
    subscribeToHealthInformationStorage,
    () => patient ? JSON.stringify(readHealthSummary(patient, readHealthInformationSnapshot)) : null,
    () => null,
  );
  const data = useMemo(() => snapshot ? JSON.parse(snapshot) as HealthSummaryData : undefined, [snapshot]);
  const analysis = useRecordsOnlyAnalysis(patient?.patientId);
  // Each item the patient entered, tagged by how it compares with the records.
  const matches = useMemo(() => {
    if (!analysis || !data) return undefined;
    const { medications, medicationsStatus, conditions, conditionsStatus, allergies } = data.healthInformation;
    return checkYourList(analysis, {
      medications, medicationsStatus, conditions, conditionsStatus, allergies: allergies.entries,
      allergiesStatus: allergies.none ? "none" : allergies.unknown ? "unknown" : undefined,
    });
  }, [analysis, data]);
  return (
    <article className="health-summary max-w-4xl space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">My Health Passport</h1>
          {patient && <a data-summary-screen-only href="#print-health-summary" className={linkClass}>Go to print options</a>}
        </div>
        <p className="text-sm text-slate-700">Your health in one place, for you and your doctor: medications, conditions, allergies, lab results, your medical history, providers, and plans, and the questions for your next visit. Print it or download it to bring to any appointment.</p>
        <p className="text-sm text-slate-700">Reported information and document findings require human verification.</p>
        <p data-summary-print-only className="hidden text-sm">Review this summary with a healthcare professional. Keep this copy private and share it only if you choose.</p>
      </header>
      {patient ? (
        <>
          <PassportRecords patient={patient} data={data} />
          <NextVisitSection patient={patient} />
          <section aria-labelledby="health-information-heading" className="space-y-3">
            <h2 id="health-information-heading" className="text-2xl font-bold text-navy">My Health Information</h2>
            <p className="text-sm text-slate-700">What you entered on Home under Manage My Information. {matches
              ? "Each item shows how it compares with your records. Differences are listed in My Discrepancies."
              : "It is patient-reported. Once you add records, RENEW compares it with them."}</p>
            {data ? <HealthInformationSummary data={data} matches={matches} /> :
              <p role="status" className="text-sm text-slate-700">Loading saved health information from this browser…</p>}
          </section>
          <section id="print-health-summary" data-summary-screen-only aria-labelledby="print-health-summary-heading"
            className={`scroll-mt-4 border-t-4 border-t-teal-600 ${sectionClass}`}>
            <h2 id="print-health-summary-heading" className="text-2xl font-bold text-navy">Print My Health Summary</h2>
            <p className="text-sm text-slate-700">The printout includes what is on this page: your records and the health information you entered.</p>
            <button type="button" disabled={!data} onClick={() => window.print()}
              className="min-h-11 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-ink enabled:hover:bg-teal-900 disabled:opacity-60">
              Print / Save as PDF
            </button>
          </section>
        </>
      ) : <p className="text-sm text-slate-700">No patient profile is available.</p>}
    </article>
  );
}
