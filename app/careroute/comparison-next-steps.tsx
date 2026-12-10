"use client";

import Link from "next/link";
import { useState } from "react";
import {
  compareRecordsHref, comparisonFindingId, type ComparisonSnapshot, type SavedFinding,
} from "../handoff-intelligence/comparison-snapshot.ts";
import { findingReviewId, findingReviewLabels, getFindingReviewStatus, type FindingReviews } from "../handoff-intelligence/finding-review.ts";
import { useFindingReviews } from "../handoff-intelligence/use-finding-reviews.ts";
import { useSavedComparison } from "../handoff-intelligence/use-saved-comparison.ts";
import { getComparisonGuidance } from "./comparison-guidance.ts";
import {
  findingFollowUpLabels, getFindingFollowUpStatus, isFindingFollowUpStatus,
  type FindingFollowUps, type FindingFollowUpStatus,
} from "./finding-follow-up.ts";
import { useFindingFollowUps } from "./use-finding-follow-ups.ts";

function SourceReference({ name, source }: { name: string; source: SavedFinding["sources"][number] }) {
  const pageNumbers = [...source.citations, ...source.values].map(({ pageNumber }) => pageNumber);
  const pages = [...new Set(pageNumbers.filter((page) => page !== undefined))].sort((a, b) => a - b);

  return (
    <li className="wrap-anywhere">
      <span className="font-medium">{name}</span>
      {pages.length > 0 && ` · ${pages.length === 1 ? "Page" : "Pages"} ${pages.join(", ")}`}
      {!source.citations.length ? " · No matching entry identified" : pageNumbers.includes(undefined) &&
        (pages.length ? " · Some page numbers unavailable" : " · Page number unavailable")}
      {source.values[0] && <p className="line-clamp-2 text-slate-600">{source.values[0].text}</p>}
    </li>
  );
}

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
        <select value={status} className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal"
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

export function ComparisonNextStepsContent({ comparison, reviews = {}, followUps = {}, onFollowUpChange }: {
  comparison?: ComparisonSnapshot;
  reviews?: FindingReviews;
  followUps?: FindingFollowUps;
  onFollowUpChange?: SaveFollowUp;
}) {
  return (
    <section id="my-next-steps" aria-labelledby="my-next-steps-heading" className="scroll-mt-4 rounded-2xl border border-slate-200 border-t-4 border-t-teal-600 bg-white p-5 shadow-sm sm:p-8">
      <h2 id="my-next-steps-heading" className="text-2xl font-bold text-navy sm:text-3xl">My Next Steps</h2>
      {comparison?.findings.length ? (
        <ul className="mt-4 grid gap-3 xl:grid-cols-2">
          {comparison.findings.map((finding, index) => {
            const { title, question } = getComparisonGuidance(finding);
            const evidenceId = comparisonFindingId(comparison.comparisonId, index);
            const findingId = findingReviewId(comparison, finding);
            const review = getFindingReviewStatus(reviews, findingId);
            return (
              <li key={JSON.stringify([comparison.patientId, comparison.comparisonId, findingId])} className="min-w-0 rounded-xl border border-slate-200 bg-canvas p-4 text-sm leading-relaxed text-slate-700">
                <h3 className="text-base font-bold wrap-anywhere text-navy">
                  {title}{finding.medicationName && ` · ${finding.medicationName}`}
                </h3>
                <p className="mt-1 font-medium text-teal-900">Human review required</p>
                <p className="mt-1"><span className="font-semibold">Your review</span> · {findingReviewLabels[review]}</p>
                <p className="mt-2">{finding.description}</p>
                <ul aria-label="Source records" className="mt-2 space-y-1">
                  <SourceReference name={comparison.documents[0].name} source={finding.sources[0]} />
                  <SourceReference name={comparison.documents[1].name} source={finding.sources[1]} />
                </ul>
                <h4 className="mt-3 font-semibold text-navy">What to ask</h4>
                <p>{question}</p>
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
          <p className="mt-2 text-sm text-slate-700">No document comparison findings are currently saved.</p>
          <Link href={compareRecordsHref} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900">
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

export function ComparisonNextSteps({ patientId }: { patientId?: string }) {
  const comparison = useSavedComparison(patientId);
  const { reviews } = useFindingReviews(comparison);
  const { followUps, saveFollowUp } = useFindingFollowUps(comparison);
  return <ComparisonNextStepsContent comparison={comparison} reviews={reviews} followUps={followUps} onFollowUpChange={saveFollowUp} />;
}
