"use client";

import Link from "next/link";
import type { Patient } from "@/src/types/patient";
import { cardClass, linkClass } from "./records/record-ui";
import { getDiscrepancyStatus, isResolvedDiscrepancy } from "./records/record-library";
import { useDiscrepancyReviews, useRecordAnalysis, useRecordLibrary } from "./records/use-record-library";
import { StethyMascot } from "./stethy/stethy-mascot";
import { openStethy } from "./stethy/stethy-store";

const quickActions = [
  { href: "/my-documents", title: "Upload documents", description: "Add discharge papers, visit notes, or lab reports." },
  { href: "/my-discrepancies", title: "Review discrepancies", description: "See where your records disagree and track answers." },
  { href: "/doctor-visit-prep", title: "Prepare for a visit", description: "Build a printable list of questions for your doctor." },
  { href: "/health-passport", title: "Health Passport", description: "A summary to print or download and bring with you." },
];

function Stat({ value, label, href }: { value: number; label: string; href: string }) {
  return (
    <Link href={href} className="rounded-xl border border-slate-200 bg-canvas p-4 hover:border-teal-700">
  <span className="block font-display text-3xl font-bold text-teal-800">{value}</span>
  <span className="text-sm text-slate-700">{label}</span>
    </Link>
  );
}

/** Top of Home: a count of records and discrepancies, shown once there are records. */
export function HomeRecordsGlance({ patient }: { patient: Patient }) {
  const { library } = useRecordLibrary(patient.patientId);
  const analysis = useRecordAnalysis(patient.patientId);
  const { reviews } = useDiscrepancyReviews(patient.patientId);
  const documents = library?.documents ?? [];
  const outstanding = analysis?.discrepancies.filter(({ id }) => !isResolvedDiscrepancy(getDiscrepancyStatus(reviews, id))) ?? [];
  const highPriority = outstanding.filter(({ priority }) => priority === "high");
  const usesSample = documents.some(({ source }) => source === "sample");

  // Shown once there are records: before that, the Upload documents quick action covers the first step.
  if (!documents.length) return null;
  return (
    <section className={cardClass} aria-labelledby="home-records">
      <h2 id="home-records" className="text-xl font-bold text-navy">My records at a glance</h2>
      {usesSample && <p className="mt-1 text-sm text-slate-600">Includes fictional sample records.</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Stat value={documents.length} label={documents.length === 1 ? "record" : "records"} href="/my-documents" />
        <Stat value={outstanding.length} label="discrepancies to review" href="/my-discrepancies" />
        <Stat value={highPriority.length} label="high priority" href="/my-discrepancies" />
      </div>
      {highPriority.length > 0 && (
        <div className="mt-4">
          <h3 className="font-semibold text-navy">Ask about these first</h3>
          <ul className="mt-2 grid gap-1 text-sm">
            {highPriority.slice(0, 3).map(({ id, title }) => (
              <li key={id}><Link href={`/my-discrepancies#${id}`} className={linkClass}>{title}</Link></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function HomeQuickActions() {
  return (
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
      {/* Centered: alone on its own row in two columns, the middle card under three columns. */}
      <li className="sm:col-span-2 sm:mx-auto sm:w-[calc(50%-0.375rem)] xl:col-span-1 xl:col-start-2 xl:w-full">
        <button type="button" onClick={openStethy}
          className="group flex h-full w-full items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-surface p-4 text-left shadow-sm hover:border-teal-600 hover:bg-teal-50">
          <span>
            <span className="block text-lg font-bold text-navy">Ask Ren</span>
            <span className="mt-1 block text-sm text-slate-700">Questions about your records, medical words, or where to find something.</span>
          </span>
          <StethyMascot idPrefix="home-stethy" className="size-10 shrink-0" animated={false} />
        </button>
      </li>
    </ul>
  </section>
  );
}
