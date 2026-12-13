"use client";

import Link from "next/link";
import type { Patient } from "@/src/types/patient";
import { buttonClass, cardClass, linkClass } from "./records/record-ui";
import { getDiscrepancyStatus, isResolvedDiscrepancy } from "./records/record-library";
import { useDiscrepancyReviews, useRecordAnalysis, useRecordLibrary } from "./records/use-record-library";
import { StethyMascot } from "./stethy/stethy-mascot";
import { openStethy } from "./stethy/stethy-store";

const quickActions = [
  { href: "/handoff-intelligence", title: "Upload documents", description: "Add discharge papers, visit notes, or lab reports." },
  { href: "/discrepancies", title: "Review discrepancies", description: "See where your records disagree and track answers." },
  { href: "/visit-prep", title: "Prepare for a visit", description: "Build a printable list of questions for your doctor." },
  { href: "/medbridge", title: "Health Passport", description: "A summary to print or download and bring with you." },
];

function Stat({ value, label, href }: { value: number; label: string; href: string }) {
  return (
    <Link href={href} className="rounded-xl border border-slate-200 bg-canvas p-4 hover:border-teal-700">
      <span className="block font-display text-3xl font-bold text-teal-800">{value}</span>
      <span className="text-sm text-slate-700">{label}</span>
    </Link>
  );
}

export function HomeOverview({ patient }: { patient: Patient }) {
  const { library } = useRecordLibrary(patient.patientId);
  const analysis = useRecordAnalysis(patient.patientId);
  const { reviews } = useDiscrepancyReviews(patient.patientId);
  const documents = library?.documents ?? [];
  const outstanding = analysis?.discrepancies.filter(({ id }) => !isResolvedDiscrepancy(getDiscrepancyStatus(reviews, id))) ?? [];
  const highPriority = outstanding.filter(({ priority }) => priority === "high");
  const currentMedications = analysis?.profile.medications.filter(({ status }) => status === "in-latest") ?? [];
  const usesSample = documents.some(({ source }) => source === "sample");

  return (
    <div className="space-y-6">
      <section className={cardClass} aria-labelledby="home-records">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="home-records" className="text-xl font-bold text-navy">My records at a glance</h2>
            {usesSample && <p className="mt-1 text-sm text-slate-600">Includes fictional sample records.</p>}
          </div>
          {documents.length > 0 && <Link href="/handoff-intelligence" className={buttonClass}>Add documents</Link>}
        </div>
        {documents.length ? (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <Stat value={documents.length} label={documents.length === 1 ? "record" : "records"} href="/handoff-intelligence" />
              <Stat value={outstanding.length} label="discrepancies to review" href="/discrepancies" />
              <Stat value={highPriority.length} label="high priority" href="/discrepancies" />
              <Stat value={analysis?.careGaps.length ?? 0} label="things missing" href="/whats-missing" />
            </div>
            {highPriority.length > 0 && (
              <div className="mt-4">
                <h3 className="font-semibold text-navy">Ask about these first</h3>
                <ul className="mt-2 grid gap-1 text-sm">
                  {highPriority.slice(0, 3).map(({ id, title }) => (
                    <li key={id}><Link href={`/discrepancies#${id}`} className={linkClass}>{title}</Link></li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <div className="mt-3">
            <p className="max-w-2xl text-slate-700">
              Upload your medical documents and RENEW will gather your medications, diagnoses, allergies, and lab results in one place,
              and show where your records disagree.
            </p>
            <div className="mt-4 flex flex-wrap items-start gap-3">
              <Link href="/handoff-intelligence" className={buttonClass}>Upload documents</Link>
            </div>
          </div>
        )}
      </section>

      {analysis && (
        <section className={cardClass} aria-labelledby="home-medications">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="home-medications" className="text-xl font-bold text-navy">My medications</h2>
            <Link href="/my-health" className={`${linkClass} text-sm`}>See My Health</Link>
          </div>
          {currentMedications.length ? (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {currentMedications.map((medication) => (
                <li key={medication.key} className="rounded-xl border border-slate-200 p-3">
                  <p className="font-semibold text-navy">{medication.label}</p>
                  <p className="text-sm text-slate-700">{medication.detail ?? "Dose not listed"}</p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-slate-700">No medication list found in your most recent record.</p>}
          <p className="mt-3 text-xs text-slate-600">From your most recent record. Confirm with your pharmacist or prescriber before making any change.</p>
        </section>
      )}

      <section aria-labelledby="home-actions">
        <h2 id="home-actions" className="text-xl font-bold text-navy">Quick actions</h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {quickActions.map(({ href, title, description }) => (
            <li key={href}>
              <Link href={href} className="group flex h-full items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-sm hover:border-teal-600 hover:bg-teal-50">
                <span>
                  <span className="block text-lg font-bold text-navy">{title}</span>
                  <span className="mt-1 block text-sm text-slate-700">{description}</span>
                </span>
                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-teal-50 font-semibold text-teal-900 group-hover:bg-teal-100">&rarr;</span>
              </Link>
            </li>
          ))}
          <li>
            <button type="button" onClick={openStethy}
              className="group flex h-full w-full items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-surface p-4 text-left shadow-sm hover:border-teal-600 hover:bg-teal-50">
              <span>
                <span className="block text-lg font-bold text-navy">Ask Stethy</span>
                <span className="mt-1 block text-sm text-slate-700">Questions about your records, medical words, or where to find something.</span>
              </span>
              <StethyMascot idPrefix="home-stethy" className="size-10 shrink-0" animated={false} />
            </button>
          </li>
        </ul>
      </section>
    </div>
  );
}
