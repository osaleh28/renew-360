import type { Metadata } from "next";
import Link from "next/link";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { demoPatients } from "@/src/data/demo-patients";
import { MedSafeMedications } from "./medsafe-medications";
import { MedicationIssues } from "./medication-issues-list";
import { MedicationContinuityActionPlan } from "./medication-continuity-action-plan";

export const metadata: Metadata = {
  title: "MedSafe Medication Dashboard | RENEW 360",
};

export default function MedSafePage() {
  const [patient] = demoPatients;

  return (
    <DashboardShell view="medsafe">
      <div className="space-y-6 sm:space-y-8">
        <header>
          <h1 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">MedSafe Medication Dashboard</h1>
          <p className="mt-2 text-sm text-slate-700">
            {patient ? `Fictional patient · ${patient.name}` : "Fictional demonstration data"}
          </p>
        </header>
        {patient && (
          <section aria-labelledby="medsafe-continuity-heading" className="rounded-2xl border border-slate-200 border-t-4 border-t-teal-600 bg-white p-5 shadow-sm sm:p-8">
            <h2 id="medsafe-continuity-heading" className="text-xl font-bold text-navy sm:text-2xl">Medication Continuity Action Plan</h2>
            <p className="mt-2 text-sm text-slate-700">Based on saved supply inputs and the latest saved medical-record comparison.</p>
            <MedicationContinuityActionPlan patientId={patient.patientId} medications={patient.medications} />
          </section>
        )}
        <section aria-labelledby="medsafe-medications-heading" className="rounded-2xl border border-slate-200 border-t-4 border-t-teal-600 bg-white p-5 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 id="medsafe-medications-heading" className="text-xl font-bold text-navy sm:text-2xl">Medications</h2>
            {patient && (
              <Link href="/#health-information-heading" className="inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-teal-800 hover:underline">
                Manage medications on Dashboard
              </Link>
            )}
          </div>
          {patient ? <MedSafeMedications patientId={patient.patientId} medications={patient.medications} />
            : <p className="mt-3 text-sm text-slate-700">No fictional patient profile is available.</p>}
        </section>
        {patient && (
          <section aria-labelledby="medsafe-issues-heading" className="rounded-2xl border border-slate-200 border-t-4 border-t-teal-600 bg-white p-5 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 id="medsafe-issues-heading" className="text-xl font-bold text-navy sm:text-2xl">Medication Issues from Medical Records</h2>
              <Link href="/handoff-intelligence#document-comparison" className="inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-teal-800 hover:underline">
                Review in Handoff Intelligence
              </Link>
            </div>
            <MedicationIssues patientId={patient.patientId} />
          </section>
        )}
      </div>
    </DashboardShell>
  );
}
