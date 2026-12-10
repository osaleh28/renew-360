"use client";

import Link from "next/link";
import { careRulesVersion } from "@/src/lib/clinical-safety-checks";
import type { Patient } from "@/src/types/patient";
import { PriorityBadge } from "../handoff-intelligence/reconciliation-panel";
import { cardClass, linkClass, PageHeading, RecordsEmptyState, SourceExcerpts } from "../records/record-ui";
import { useRecordAnalysis } from "../records/use-record-library";

export function WhatsMissingView({ patient }: { patient: Patient }) {
  const analysis = useRecordAnalysis(patient.patientId);
  if (!analysis) {
    return (
      <div className="space-y-6">
        <PageHeading title="What's Missing?" />
        <RecordsEmptyState patientId={patient.patientId} what="what your records may be missing" />
      </div>
    );
  }
  const { careGaps, careRules, transitionNeeds, records } = analysis;
  const found = careRules.filter(({ status }) => status === "found").length;

  return (
    <div className="space-y-6">
      <PageHeading title="What's Missing?">
        <p>
          RENEW checks your {records.length} records for care that your conditions and medications usually need, and for the basics of a
          safe move into community care. &ldquo;Missing&rdquo; means not found in these documents. It may exist somewhere else.
        </p>
      </PageHeading>

      <section className={cardClass}>
        <h2 className="text-xl font-bold text-navy">Possible gaps in care</h2>
        <p className="mt-1 text-sm text-slate-700">Based on the conditions and medications in your records.</p>
        {careGaps.length === 0 ? <p className="mt-3 text-sm font-semibold text-navy">No care gaps were found by the rules below.</p> : (
          <ul className="mt-4 grid gap-3">
            {careGaps.map((gap) => (
              <li key={gap.ruleId} className="rounded-xl border border-slate-200 bg-canvas p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold tracking-wide text-teal-900 uppercase">Rule {gap.ruleId}</p>
                    <h3 className="mt-1 font-semibold text-navy">{gap.title}</h3>
                  </div>
                  <PriorityBadge priority={gap.priority} />
                </div>
                <p className="mt-2 text-sm text-slate-700">{gap.detail}</p>
                <details className="mt-2">
                  <summary className="w-fit cursor-pointer py-1 text-sm font-semibold text-teal-800">Why RENEW flagged this</summary>
                  <SourceExcerpts sources={gap.evidence.map((evidence) => {
                    const record = records.find(({ id }) => id === evidence.documentId);
                    return { ...evidence, documentName: record?.title ?? "Record", date: record?.date };
                  })} />
                </details>
              </li>
            ))}
          </ul>
        )}
        <details className="mt-4 rounded-xl border border-slate-200 bg-canvas p-4 text-sm">
          <summary className="cursor-pointer font-semibold text-navy">Rules checked: {found} found, {careGaps.length} not found · {careRulesVersion}</summary>
          <ul className="mt-3 grid gap-2">
            {careRules.map((rule) => (
              <li key={rule.ruleId} className="flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-2">
                <span className="text-slate-700"><span className="font-semibold text-navy">{rule.name}</span> · {rule.summary}</span>
                <span className={`text-xs font-bold uppercase ${rule.status === "gap" ? "text-rose-800" : rule.status === "found" ? "text-teal-900" : "text-slate-500"}`}>
                  {rule.status === "gap" ? "Not found" : rule.status === "found" ? "Found" : "Not applicable"}
                </span>
              </li>
            ))}
          </ul>
        </details>
      </section>

      <section className={cardClass}>
        <h2 className="text-xl font-bold text-navy">Transition-of-care needs</h2>
        <p className="mt-1 text-sm text-slate-700">Things that help people stay well in the first weeks after a move in care.</p>
        {transitionNeeds.length === 0 ? <p className="mt-3 text-sm font-semibold text-navy">Your records cover these basics.</p> : (
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {transitionNeeds.map((need) => (
              <li key={need.id} className="flex flex-col rounded-xl border border-slate-200 bg-canvas p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-navy">{need.title}</h3>
                  <PriorityBadge priority={need.priority} />
                </div>
                <p className="mt-2 flex-1 text-sm text-slate-700">{need.detail}</p>
                <Link href={need.action.href} className={`mt-3 text-sm ${linkClass}`}>{need.action.label}</Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
