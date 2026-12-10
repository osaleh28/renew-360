"use client";

import Link from "next/link";
import { useEffect, useId } from "react";
import { medicalInformationCategories } from "@/src/lib/extract-medical-information";
import { DocumentEvidence } from "./comparison-evidence";
import { discrepanciesHref, comparisonFindingId, type ComparisonSnapshot, type SavedFinding } from "./comparison-snapshot";
import type { DocumentComparisonResult, DocumentComparisonSource } from "./document-comparison-data";
import type { ComparisonProgress } from "./document-comparison-workflow";
import { describeDoseDifference, getFindingPriority, priorityRank, type ReviewPriority } from "./finding-priority.ts";
import {
  checkReviewId, findingReviewId, getFindingReviewStatus, isResolvedReview, reviewChoicesFor,
  type FindingReviewDetail, type FindingReviewStatus,
} from "./finding-review.ts";
import { MatchedConcepts, PriorityBadge, ReconciliationSummary, ReviewControl, SafetyChecks } from "./reconciliation-panel";
import { useFindingReviews } from "./use-finding-reviews.ts";

export type ComparisonSelection = {
  firstId: string;
  secondId: string;
  result?: DocumentComparisonResult;
  evidence?: ComparisonSnapshot;
  progress?: ComparisonProgress;
  error?: string;
};
type PreparedDocument = DocumentComparisonResult["documents"][number];

const categoryLabels = new Map(medicalInformationCategories.map(({ id, label }) => [id, label]));
const listFormat = new Intl.ListFormat("en-US", { style: "long", type: "conjunction" });

function DocumentValues({ title, values }: { title: string; values: SavedFinding["sources"][number]["values"] }) {
  return (
    <section className="min-w-0 rounded-lg border border-slate-200 bg-canvas p-3 text-sm">
      <h6 className="font-semibold wrap-anywhere text-navy">{title}</h6>
      {values.length === 0 && <p className="mt-1 text-slate-700">No matching entry was identified in this record.</p>}
      <ul className="mt-1 space-y-2">
        {[...new Map(values.map((item) => [JSON.stringify(item), item])).entries()].map(([key, item]) => (
          <li key={key}>
            <p className="wrap-anywhere whitespace-pre-wrap text-navy">{item.text}</p>
            <p className="text-xs text-slate-700">
              {item.pageNumber === undefined ? "Page number unavailable" : `Page ${item.pageNumber}`}
              {item.medicationStatus && ` · Medication status: ${item.medicationStatus}`}
              {item.conditionStatus && ` · ${item.conditionStatus}`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FindingCard({ id, finding, documents, saved, priority, reviewStatus, reviewDetail, saveReview }: {
  id: string;
  finding: SavedFinding;
  documents: ComparisonSnapshot["documents"];
  saved: boolean;
  priority: ReviewPriority;
  reviewStatus: FindingReviewStatus;
  reviewDetail?: FindingReviewDetail;
  saveReview: (status: FindingReviewStatus, note?: string) => "saved" | "changed" | "unavailable";
}) {
  const [first, second] = documents;
  const [firstSource, secondSource] = finding.sources;
  const doseDifference = describeDoseDifference(finding);
  const highlights = (source: typeof firstSource) => source.values.map(({ text }) => text);
  const rawSubject = finding.medicationName ?? [...firstSource.values, ...secondSource.values][0]?.text;
  const subject = rawSubject && rawSubject.charAt(0).toUpperCase() + rawSubject.slice(1);
  const choiceLabels: Partial<Record<FindingReviewStatus, string>> = {
    "confirmed-first": `Care team confirmed: ${first.name} is correct`,
    "confirmed-second": `Care team confirmed: ${second.name} is correct`,
  };
  return (
    <li id={id} tabIndex={-1} className="min-w-0 scroll-mt-4 rounded-xl border border-slate-200 bg-surface p-4 target:border-teal-700">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h5 className="min-w-0 font-semibold text-navy">
          {finding.type === "present-in-one" ? "Documentation Difference" : "Possible Discrepancy"} — Human Review Required
        </h5>
        <div className="flex items-center gap-2">
          {isResolvedReview(reviewStatus) && <span className="text-xs font-bold tracking-wide text-teal-900 uppercase">Resolved</span>}
          <PriorityBadge priority={priority} />
        </div>
      </div>
      <p className="mt-1 text-sm text-slate-700">
        {categoryLabels.get(finding.category)}{subject ? ` · ${subject}` : ""} · {finding.description}
      </p>
      {doseDifference && <p className="mt-2 text-sm font-semibold text-amber-900"><span aria-hidden="true">⚠ </span>{doseDifference} No reason for the change was found in these records.</p>}
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        <DocumentValues title={first.name} values={firstSource.values} />
        <DocumentValues title={second.name} values={secondSource.values} />
      </div>
      <details open={saved || undefined} className="mt-3 border-t border-slate-200 pt-1">
        <summary className="w-fit cursor-pointer rounded-sm py-3 text-sm font-semibold text-teal-800">
          View Supporting Evidence
        </summary>
        <div className="grid gap-2 md:grid-cols-2">
          <DocumentEvidence title={first.name} citations={firstSource.citations} incomplete={firstSource.incomplete} canPreview={!saved} highlights={highlights(firstSource)} />
          <DocumentEvidence title={second.name} citations={secondSource.citations} incomplete={secondSource.incomplete} canPreview={!saved} highlights={highlights(secondSource)} />
        </div>
      </details>
      <ReviewControl choices={reviewChoicesFor(finding)} labels={choiceLabels} status={reviewStatus} detail={reviewDetail} onSave={saveReview} />
    </li>
  );
}

function ComparisonCoverage({ record, coverage }: {
  record: PreparedDocument;
  coverage: DocumentComparisonResult["coverage"][number];
}) {
  const withheld = record.provenance.filter(({ withheldReason }) => withheldReason);
  const incomplete = withheld.some(({ withheldReason }) => withheldReason === "source-location-unavailable");
  const { uncertain, unavailable } = coverage;
  if (!unavailable.length && !uncertain.length && !withheld.length && !record.needsReview.length &&
      !record.medicationDoseConflicts.length && record.aiStatus !== "processing" && record.aiStatus !== "error") return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-surface p-3 text-sm wrap-anywhere text-slate-700">
      <p className="font-semibold text-navy">{record.comparisonDocument.name}</p>
      {unavailable.length > 0 && (
        <p className="mt-1">No eligible extracted information for {listFormat.format(unavailable.map((category) => categoryLabels.get(category) ?? category))}.</p>
      )}
      {uncertain.length > 0 && (
        <p className="mt-1">Review source details for {listFormat.format(uncertain.map((category) => categoryLabels.get(category) ?? category))}.</p>
      )}
      {incomplete && <p className="mt-1">Some findings lacked usable source evidence and were held out of this comparison.</p>}
      {withheld.some(({ withheldReason }) => withheldReason === "source-needs-review") && (
        <p className="mt-1">Findings with uncertain wording or source concerns remain in the summary for review.</p>
      )}
      {withheld.some(({ withheldReason }) => withheldReason === "missing-value") && <p className="mt-1">Some findings lacked an extracted value.</p>}
      {withheld.some(({ withheldReason }) => withheldReason === "discontinued-medication") && (
        <p className="mt-1">Discontinued medications were excluded from current medication comparison.</p>
      )}
      {record.needsReview.length > 0 && <p className="mt-1">Items in Needs Human Review stayed outside automatic comparison.</p>}
      {record.medicationDoseConflicts.length > 0 && <p className="mt-1">Extraction methods reported different doses within this document. Review the original evidence.</p>}
      {record.aiStatus === "processing" && <p className="mt-1">AI enhancement was still running. Select Compare Documents again to include newer findings.</p>}
      {record.aiStatus === "error" && <p className="mt-1">AI enhancement was unavailable. This comparison uses the eligible local findings.</p>}
    </div>
  );
}

export function DocumentComparison({ documents, selection, savedComparison, onSelectionChange, onCompare }: {
  documents: readonly DocumentComparisonSource[];
  selection: ComparisonSelection;
  savedComparison?: ComparisonSnapshot;
  onSelectionChange: (selection: ComparisonSelection) => void;
  onCompare: () => void;
}) {
  const headingId = useId();
  const hasEnoughDocuments = documents.length >= 2;
  const { firstId, secondId, result, progress, error } = selection;
  const evidence = selection.evidence ?? (progress ? undefined : savedComparison);
  const { reviews, details, saveReview } = useFindingReviews(evidence);
  const rankedFindings = (evidence?.findings ?? []).map((finding, index) => ({
    finding, index, priority: getFindingPriority(finding), reviewId: evidence ? findingReviewId(evidence, finding) : "",
  })).sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || a.index - b.index);
  const checks = evidence?.checks ?? [];
  const reviewItems = [
    ...rankedFindings.map(({ priority, reviewId }) => ({ priority, id: reviewId })),
    ...checks.map((check) => ({ priority: check.priority as ReviewPriority, id: checkReviewId(check) })),
  ];
  const resolvedCount = reviewItems.filter(({ id }) => isResolvedReview(getFindingReviewStatus(reviews, id))).length;
  const canCompare = firstId !== secondId && documents.some(({ id }) => id === firstId) && documents.some(({ id }) => id === secondId);
  const selectClass = "min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-surface px-3 py-2 text-sm text-navy";

  useEffect(() => {
    if (!evidence) return;
    const index = evidence.findings.findIndex((_, index) =>
      window.location.hash === "#" + comparisonFindingId(evidence.comparisonId, index));
    if (index < 0) return;
    const target = document.getElementById(comparisonFindingId(evidence.comparisonId, index));
    if (target) {
      const details = target.querySelector("details");
      if (details) details.open = true;
      target.focus({ preventScroll: true });
      target.scrollIntoView();
    }
  }, [evidence]);

  return (
    <section id="document-comparison" aria-labelledby={headingId} className="mt-6 border-t border-slate-200 pt-5">
      <h3 id={headingId} className="font-semibold text-navy">Document Comparison</h3>
      <p className="mt-1 text-sm text-slate-600" role="status">
        {hasEnoughDocuments ? "Choose two uploaded documents. Comparison reads and analyzes any documents that still need local analysis."
          : "Upload at least two documents to compare them."}
      </p>
      <form
        className="mt-3 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (canCompare && !progress) onCompare();
        }}
      >
        {hasEnoughDocuments && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-2.5 text-sm font-medium text-navy">
              Document 1
              <select value={firstId} onChange={(event) => onSelectionChange({ firstId: event.target.value, secondId })} className={selectClass}>
                <option value="">Select Document 1</option>
                {documents.map(({ id, name }) => <option key={id} value={id} disabled={id === secondId}>{name}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-2.5 text-sm font-medium text-navy">
              Document 2
              <select value={secondId} onChange={(event) => onSelectionChange({ firstId, secondId: event.target.value })} className={selectClass}>
                <option value="">Select Document 2</option>
                {documents.map(({ id, name }) => <option key={id} value={id} disabled={id === firstId}>{name}</option>)}
              </select>
            </label>
          </div>
        )}
        <button type="submit" disabled={!canCompare || !!progress} className="min-h-11 rounded-lg bg-teal-800 px-3 text-sm font-semibold text-ink enabled:hover:bg-teal-900 disabled:opacity-60">
          Compare Documents
        </button>
      </form>

      <p role="status" className="mt-3 text-sm font-semibold wrap-anywhere text-navy">
        {progress?.phase === "reading" && `Reading document: ${progress.name}…`}
        {progress?.phase === "extracting" && `Extracting medical information from ${progress.name}…`}
        {progress?.phase === "comparing" && "Comparing records…"}
        {result && "Comparison complete."}
      </p>
      {error && <p role="alert" className="mt-2 text-sm wrap-anywhere text-slate-700">{error}</p>}

      {evidence && (
        <section className="mt-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h4 className="font-semibold text-navy">{result ? "Comparison Results" : "Latest Saved Comparison Results"}</h4>
            <Link href={discrepanciesHref} className="inline-flex min-h-11 items-center rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-ink hover:bg-teal-900">
              Review all discrepancies
            </Link>
          </div>
          <ReconciliationSummary total={reviewItems.length} resolved={resolvedCount}
            high={reviewItems.filter(({ priority, id }) => priority === "high" && !isResolvedReview(getFindingReviewStatus(reviews, id))).length}
            open={reviewItems.length - resolvedCount} />
          <p role="status" className="text-sm font-semibold text-navy">
            {evidence.findings.length === 0
              ? "No differences identified from comparable findings."
              : `${evidence.findings.length} ${evidence.findings.length === 1 ? "difference needs" : "differences need"} review`}
          </p>
          <p className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm leading-relaxed text-teal-900">
            {result ? "Results include local analysis and any AI findings available when you selected Compare Documents. " : "Saved excerpts are shown below. Original files are available only while they are open. "}
            Missing documentation leaves the clinical status unknown. Review differences against both original records.
          </p>
          {result?.documents.map((record, index) => (
            <ComparisonCoverage key={record.comparisonDocument.id} record={record} coverage={result.coverage[index]} />
          ))}
          {evidence.matchedConcepts && <MatchedConcepts matches={evidence.matchedConcepts} />}
          {rankedFindings.length > 0 && (
            <ul className="grid gap-3">
              {rankedFindings.map(({ finding, index, priority, reviewId }) => (
                <FindingCard key={`${evidence.comparisonId}/${reviewId}`} id={comparisonFindingId(evidence.comparisonId, index)} finding={finding}
                  documents={evidence.documents} saved={!result} priority={priority}
                  reviewStatus={getFindingReviewStatus(reviews, reviewId)} reviewDetail={details[reviewId]}
                  saveReview={(status, note) => saveReview(reviewId, status, note)} />
              ))}
            </ul>
          )}
          <SafetyChecks comparison={evidence} canPreview={!!result} saveReview={saveReview}
            reviewOf={(check) => {
              const id = checkReviewId(check);
              return { id, status: getFindingReviewStatus(reviews, id), detail: details[id] };
            }} />
        </section>
      )}
    </section>
  );
}
