"use client";

import Link from "next/link";
import { useState } from "react";
import {
  compareRecordsHref, comparisonFindingId, type ComparisonSnapshot, type SavedFinding,
} from "../handoff-intelligence/comparison-snapshot.ts";
import { findingReviewId, findingReviewLabels, getFindingReviewStatus, type FindingReviews } from "../handoff-intelligence/finding-review.ts";
import { useFindingReviews } from "../handoff-intelligence/use-finding-reviews.ts";
import { useSavedComparison } from "../handoff-intelligence/use-saved-comparison.ts";
import type { Patient } from "../../src/types/patient";
import { getComparisonGuidance } from "./comparison-guidance.ts";
import { DaysLeftControl, UrgencyBadge, WhyItMatters } from "./finding-urgency.tsx";
import { getFindingUrgency, sortByUrgency } from "./finding-to-fix.ts";
import {
  findingFollowUpLabels, getFindingFollowUpStatus, isFindingFollowUpStatus,
  type FindingFollowUps, type FindingFollowUpStatus,
} from "./finding-follow-up.ts";
import { useFindingFollowUps } from "./use-finding-follow-ups.ts";
import { resolveDaysLeft, useDaysLeft } from "./use-days-left.ts";

function SourceReference({ name, source }: { name: string; source: SavedFinding["sources"][number] }) {
  const excerpts = new Map(source.citations.map(({ pageNumber, sourceText }) =>
    [JSON.stringify([pageNumber, sourceText]), { pageNumber, sourceText }]));

  return (
    <li className="rounded-lg border border-slate-200 bg-surface p-3 wrap-anywhere">
      <p className="font-semibold text-navy">{name}</p>
      {excerpts.size ? (
        <>
          <ul className="mt-2 space-y-2">
            {[...excerpts].map(([key, { pageNumber, sourceText }]) => (
              <li key={key}>
                <p className="text-xs font-medium text-slate-700">{pageNumber === undefined ? "Page number unavailable" : `Page ${pageNumber}`}</p>
                <blockquote className="mt-1 border-l-2 border-teal-600 pl-2 whitespace-pre-wrap">{sourceText}</blockquote>
              </li>
            ))}
          </ul>
          {source.incomplete && <p className="mt-2 text-slate-600">Some supporting evidence is unavailable.</p>}
        </>
      ) : <p className="mt-1 text-slate-600">No matching entry identified in this record.</p>}
    </li>
  );
}

const findingTypes: Record<SavedFinding["type"], string> = {
  "present-in-one": "Documentation difference",
  "different-value": "Possible discrepancy",
  "direct-conflict": "Conflicting documentation",
};

type SaveFollowUp = ReturnType<typeof useFindingFollowUps>["saveFollowUp"];

function FindingFollowUpControl({ id, status, onChange }: {
  id: string;
  status: FindingFollowUpStatus;
  onChange?: SaveFollowUp;
}) {
  const [feedback, setFeedback] = useState("");
  return (
    <div className="mt-2 border-t border-slate-200 pt-3">
      <label className="grid max-w-sm gap-1 font-semibold text-navy">
        Patient-reported follow-up
        <select value={status} className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base font-normal"
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (!onChange || !isFindingFollowUpStatus(value)) return;
            const result = onChange(id, value);
            setFeedback(result === "saved" ? "Follow-up saved in this browser."
              : result === "changed" ? "The saved follow-up changed. Check the current selection and try again."
                : "Could not save your follow-up in this browser.");
          }}>
          {Object.entries(findingFollowUpLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <p role="status" className="mt-1 font-medium text-navy">{feedback}</p>
    </div>
  );
}

export function ComparisonNextStepsContent({
  comparison, reviews = {}, followUps = {}, onFollowUpChange, medsafeDaysLeft = {}, reportedDaysLeft = {}, onSaveDaysLeft,
}: {
  comparison?: ComparisonSnapshot;
  reviews?: FindingReviews;
  followUps?: FindingFollowUps;
  onFollowUpChange?: SaveFollowUp;
  medsafeDaysLeft?: Record<string, number>;
  reportedDaysLeft?: Record<string, number>;
  onSaveDaysLeft?: (medicationName: string, days: number | undefined) => string;
}) {
  const daysLeftFor = (finding: SavedFinding) => resolveDaysLeft(finding.medicationName, medsafeDaysLeft, reportedDaysLeft);
  const urgencyOf = (finding: SavedFinding) => getFindingUrgency(finding, daysLeftFor(finding)?.days);
  // Keep each finding's saved index so evidence links still point at the right comparison entry.
  const ordered = comparison ? sortByUrgency(comparison.findings.map((finding, index) => ({ finding, index })), ({ finding }) => urgencyOf(finding)) : [];
  const urgentCount = ordered.filter(({ finding }) => urgencyOf(finding).level === "urgent").length;
  return (
    <section id="my-next-steps" aria-labelledby="my-next-steps-heading" className="scroll-mt-4 rounded-2xl border border-slate-200 border-t-4 border-t-teal-600 bg-surface p-5 shadow-sm sm:p-8">
      <h2 id="my-next-steps-heading" className="text-xl font-bold text-navy sm:text-2xl">Comparison findings</h2>
      {comparison?.findings.length ? (
        <p className="mt-2 text-sm text-slate-700">
          {comparison.findings.length} difference{comparison.findings.length === 1 ? "" : "s"} found{urgentCount ? `, ${urgentCount} urgent` : ""}. The most time-sensitive items are listed first. Unresolved medication items stay open in My Care Route below.
        </p>
      ) : null}
      {comparison?.findings.length ? (
        <ul className="mt-4 grid gap-3 xl:grid-cols-2">
          {ordered.map(({ finding, index }) => {
            const { title, question } = getComparisonGuidance(finding);
            const evidenceId = comparisonFindingId(comparison.comparisonId, index);
            const findingId = findingReviewId(comparison, finding);
            const review = getFindingReviewStatus(reviews, findingId);
            return (
              <li key={JSON.stringify([comparison.patientId, comparison.comparisonId, findingId])} className="min-w-0 rounded-xl border border-slate-200 bg-canvas p-4 text-sm leading-relaxed text-slate-700">
                <UrgencyBadge urgency={urgencyOf(finding)} />
                <h3 className="mt-2 text-base font-bold wrap-anywhere text-navy">
                  {title}{finding.medicationName && ` · ${finding.medicationName}`}
                </h3>
                <p className="mt-1 font-medium text-teal-900">{findingTypes[finding.type]} · Human review required</p>
                <p className="mt-1"><span className="font-semibold">Your review</span> · {findingReviewLabels[review]}</p>
                <p className="mt-2">{finding.description}</p>
                <ul aria-label="Source records" className="mt-2 space-y-1">
                  <SourceReference name={comparison.documents[0].name} source={finding.sources[0]} />
                  <SourceReference name={comparison.documents[1].name} source={finding.sources[1]} />
                </ul>
                <WhyItMatters finding={finding} />
                <h4 className="mt-3 font-semibold text-navy">What to ask a healthcare professional</h4>
                <p>{question}</p>
                {finding.category === "medications" && finding.medicationName &&
                  <DaysLeftControl medicationName={finding.medicationName} daysLeft={daysLeftFor(finding)} onSave={onSaveDaysLeft} />}
                <Link href={`/handoff-intelligence#${evidenceId}`} aria-label={`View supporting evidence for ${title.toLowerCase()}${finding.medicationName ? ` for ${finding.medicationName}` : ""}`}
                  className="inline-flex min-h-11 items-center font-semibold text-teal-800 underline">
                  View supporting evidence
                </Link>
                <FindingFollowUpControl id={findingId} status={getFindingFollowUpStatus(followUps, findingId)} onChange={onFollowUpChange} />
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          <p className="mt-2 text-sm text-slate-700">No follow-up items yet. Compare two medical records to get started.</p>
          <Link href={compareRecordsHref} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-ink hover:bg-teal-900">
            Compare My Records
          </Link>
        </>
      )}
      <Link href="/medbridge" className="mt-4 flex min-h-11 w-fit items-center text-sm font-semibold text-teal-800 underline">
        Open Health Passport
      </Link>
    </section>
  );
}

export function ComparisonNextSteps({ patient }: { patient?: Pick<Patient, "patientId" | "medications"> }) {
  const comparison = useSavedComparison(patient?.patientId);
  const { reviews } = useFindingReviews(comparison);
  const { followUps, saveFollowUp } = useFindingFollowUps(comparison);
  const { medsafe, reported, saveDaysLeft } = useDaysLeft(patient);
  return <ComparisonNextStepsContent comparison={comparison} reviews={reviews} followUps={followUps} onFollowUpChange={saveFollowUp}
    medsafeDaysLeft={medsafe} reportedDaysLeft={reported} onSaveDaysLeft={saveDaysLeft} />;
}
