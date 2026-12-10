"use client";

import { useState } from "react";
import { discrepancyCategoryLabels, discrepancyTypeLabels, type DiscrepancyCategory, type DiscrepancyType } from "@/src/lib/record-analysis";
import type { Patient } from "@/src/types/patient";
import { ReconciliationSummary } from "../handoff-intelligence/reconciliation-panel";
import { discrepancyStatusLabels, getDiscrepancyStatus, isResolvedDiscrepancy, type DiscrepancyStatus } from "../records/record-library";
import { DiscrepancyCard, PageHeading, RecordsEmptyState } from "../records/record-ui";
import { useDiscrepancyReviews, useRecordAnalysis } from "../records/use-record-library";

type Filter<T extends string> = T | "all";
const selectClass = "min-h-11 w-full rounded-lg border border-slate-300 bg-surface px-3 text-base text-navy";

export function DiscrepanciesView({ patient }: { patient: Patient }) {
  const analysis = useRecordAnalysis(patient.patientId);
  const { reviews, saveReview } = useDiscrepancyReviews(patient.patientId);
  const [category, setCategory] = useState<Filter<DiscrepancyCategory>>("all");
  const [status, setStatus] = useState<Filter<DiscrepancyStatus> | "unresolved">("unresolved");
  const [type, setType] = useState<Filter<DiscrepancyType>>("all");

  if (!analysis) {
    return (
      <div className="space-y-6">
        <PageHeading title="My Discrepancies" />
        <RecordsEmptyState patientId={patient.patientId} what="where your records disagree" />
      </div>
    );
  }

  const all = analysis.discrepancies;
  const statusOf = (id: string) => getDiscrepancyStatus(reviews, id);
  const resolved = all.filter(({ id }) => isResolvedDiscrepancy(statusOf(id))).length;
  const shown = all.filter((discrepancy) =>
    (category === "all" || discrepancy.category === category) &&
    (type === "all" || discrepancy.type === type) &&
    (status === "all" || (status === "unresolved" ? !isResolvedDiscrepancy(statusOf(discrepancy.id)) : statusOf(discrepancy.id) === status)));
  const countIn = (value: DiscrepancyCategory) => all.filter((discrepancy) => discrepancy.category === value).length;

  return (
    <div className="space-y-6">
      <PageHeading title="My Discrepancies">
        <p>
          Places where your {analysis.records.length} records disagree, change, or leave something out. Each one shows the original
          source, why it may matter, and questions to ask. Something missing from a record does not mean it stopped or resolved.
        </p>
      </PageHeading>

      <ReconciliationSummary total={all.length} resolved={resolved} open={all.length - resolved}
        high={all.filter(({ priority, id }) => priority === "high" && !isResolvedDiscrepancy(statusOf(id))).length} />

      <section aria-label="Filter discrepancies" className="grid gap-3 rounded-2xl border border-slate-200 bg-surface p-4 sm:grid-cols-3">
        <label className="grid gap-1 text-sm font-semibold text-navy">
          Category
          <select value={category} onChange={(event) => setCategory(event.currentTarget.value as Filter<DiscrepancyCategory>)} className={selectClass}>
            <option value="all">All categories ({all.length})</option>
            {Object.entries(discrepancyCategoryLabels).map(([value, label]) => (
              <option key={value} value={value}>{label} ({countIn(value as DiscrepancyCategory)})</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold text-navy">
          Status
          <select value={status} onChange={(event) => setStatus(event.currentTarget.value as Filter<DiscrepancyStatus> | "unresolved")} className={selectClass}>
            <option value="unresolved">Not yet resolved</option>
            <option value="all">All statuses</option>
            {Object.entries(discrepancyStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold text-navy">
          Type
          <select value={type} onChange={(event) => setType(event.currentTarget.value as Filter<DiscrepancyType>)} className={selectClass}>
            <option value="all">All types</option>
            {Object.entries(discrepancyTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </section>

      <p role="status" className="text-sm font-semibold text-navy">
        Showing {shown.length} of {all.length}
      </p>
      {shown.length === 0 && <p className="text-slate-700">Nothing matches these filters.</p>}
      <ul className="grid gap-4">
        {shown.map((discrepancy) => (
          <DiscrepancyCard key={discrepancy.id} discrepancy={discrepancy} review={reviews[discrepancy.id]}
            typeLabel={discrepancyTypeLabels[discrepancy.type]} categoryLabel={discrepancyCategoryLabels[discrepancy.category]}
            onSave={(next, note) => saveReview(discrepancy.id, next, note)} />
        ))}
      </ul>
    </div>
  );
}
