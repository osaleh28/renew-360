"use client";

import { countFindingFollowUps, type FindingFollowUpStatus } from "../careroute/finding-follow-up.ts";
import { useFindingFollowUps } from "../careroute/use-finding-follow-ups.ts";
import { checkReviewId, findingReviewId, getFindingReviewStatus, isResolvedReview } from "../handoff-intelligence/finding-review.ts";
import { useFindingReviews } from "../handoff-intelligence/use-finding-reviews.ts";
import { useSavedComparison } from "../handoff-intelligence/use-saved-comparison.ts";

const followUpCountLabels: Record<FindingFollowUpStatus, string> = {
  "not-followed-up": "Not yet followed up",
  contacted: "Contact attempted",
  waiting: "Awaiting a response",
  "answer-received": "Answer reported",
};

export function DashboardComparisonOverview({ patientId }: { patientId?: string }) {
  const comparison = useSavedComparison(patientId);
  const { reviews } = useFindingReviews(comparison);
  const { followUps } = useFindingFollowUps(comparison);
  const count = comparison?.findings.length;
  const followUpCounts = comparison && countFindingFollowUps(comparison, followUps);
  const statuses = comparison?.findings.map((finding) => getFindingReviewStatus(reviews, findingReviewId(comparison, finding))) ?? [];
  const reviewedCount = statuses.filter((status) => status === "reviewed-documents").length;
  const helpCount = statuses.filter((status) => status === "needs-help").length;
  const checkStatuses = comparison?.checks?.map((check) => getFindingReviewStatus(reviews, checkReviewId(check))) ?? [];
  const allStatuses = [...statuses, ...checkStatuses];
  const resolvedCount = allStatuses.filter(isResolvedReview).length;

  return (
    <section aria-labelledby="comparison-overview-heading" className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
      <h2 id="comparison-overview-heading" className="text-xl font-bold tracking-tight text-navy">Latest Saved Comparison</h2>
      <p role="status" className="mt-1 text-sm text-slate-700">
        {count === undefined ? "Compare two records to see saved results here." : (
          count === 0 ? "No possible differences were saved for this comparison." :
            `${count} possible ${count === 1 ? "difference needs" : "differences need"} human review.`
        )}
      </p>
      {statuses.length > 0 && (
        <p className="mt-1 text-sm text-slate-700">
          <span className="font-semibold text-navy">Your review</span> · {reviewedCount} of {statuses.length} marked as reviewed · {helpCount} marked as needing help
        </p>
      )}
      {followUpCounts && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-navy">Patient-reported follow-up</h3>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-sm text-slate-700 sm:grid-cols-4">
            {Object.entries(followUpCounts).map(([status, total]) => (
              <div key={status} className="rounded-lg bg-canvas px-3 py-2">
                <dt>{followUpCountLabels[status as FindingFollowUpStatus]}</dt>
                <dd className="text-lg font-bold text-navy">{total}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <dl className="mt-3 grid gap-2 border-t border-slate-200 pt-3 text-sm text-slate-700 sm:grid-cols-3">
        <div><dt className="font-semibold text-navy">Verification</dt><dd>{comparison
          ? `${resolvedCount} of ${allStatuses.length} confirmed with your care team`
          : "Not tracked yet"}</dd></div>
        <div><dt className="font-semibold text-navy">Resolution</dt><dd>{comparison
          ? `${allStatuses.length - resolvedCount} still open${checkStatuses.length ? ` · includes ${checkStatuses.length} safety ${checkStatuses.length === 1 ? "check" : "checks"}` : ""}`
          : "Not tracked yet"}</dd></div>
        <div><dt className="font-semibold text-navy">Comparison history</dt><dd>Latest saved comparison only</dd></div>
      </dl>
    </section>
  );
}
