"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { medicalInformationCategories } from "@/src/lib/extract-medical-information";
import { DocumentEvidence } from "./comparison-evidence";
import { careRouteHref, comparisonFindingId, type ComparisonSnapshot, type SavedFinding } from "./comparison-snapshot";
import type { DocumentComparisonResult, DocumentComparisonSource } from "./document-comparison-data";
import type { ComparisonProgress } from "./document-comparison-workflow";
import { findingReviewId, findingReviewLabels, getFindingReviewStatus, isFindingReviewStatus, type FindingReviewStatus } from "./finding-review.ts";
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

function FindingCard({ id, finding, documents, saved, reviewStatus, saveReview }: {
  id: string;
  finding: SavedFinding;
  documents: ComparisonSnapshot["documents"];
  saved: boolean;
  reviewStatus: FindingReviewStatus;
  saveReview: (status: FindingReviewStatus) => "saved" | "changed" | "unavailable";
}) {
  const [first, second] = documents;
  const [firstSource, secondSource] = finding.sources;
  const reviewNote = useId();
  const [reviewFeedback, setReviewFeedback] = useState("");
  return (
    <li id={id} tabIndex={-1} className="min-w-0 scroll-mt-4 rounded-xl border border-slate-200 bg-surface p-4 target:border-teal-700">
      <h5 className="font-semibold text-navy">{finding.type === "present-in-one" ? "Documentation Difference" : "Possible Discrepancy"} — Human Review Required</h5>
      <p className="mt-1 text-sm text-slate-700">{categoryLabels.get(finding.category)} · {finding.description}</p>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        <DocumentValues title={first.name} values={firstSource.values} />
        <DocumentValues title={second.name} values={secondSource.values} />
      </div>
      <details open={saved || undefined} className="mt-3 border-t border-slate-200 pt-1">
        <summary className="w-fit cursor-pointer rounded-sm py-3 text-sm font-semibold text-teal-800">
          View Supporting Evidence
        </summary>
        <div className="grid gap-2 md:grid-cols-2">
          <DocumentEvidence title={first.name} citations={firstSource.citations} incomplete={firstSource.incomplete} canPreview={!saved} />
          <DocumentEvidence title={second.name} citations={secondSource.citations} incomplete={secondSource.incomplete} canPreview={!saved} />
        </div>
      </details>
      <div className="mt-3 border-t border-slate-200 pt-3 text-sm">
        <label className="grid max-w-sm gap-1 font-semibold text-navy">
          Your review of this finding
          <select value={reviewStatus} aria-describedby={reviewNote}
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base font-normal"
            onChange={(event) => {
              const status = event.currentTarget.value;
              if (!isFindingReviewStatus(status)) return;
              const result = saveReview(status);
              setReviewFeedback(result === "saved" ? "Your review status was saved in this browser."
                : result === "changed" ? "The saved status changed. Check the current selection and try again."
                  : "The review status could not be saved in this browser.");
            }}>
            {Object.entries(findingReviewLabels).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
          </select>
        </label>
        <p id={reviewNote} className="mt-1 text-slate-700">This records your own review. Professional review is still needed.</p>
        <p role="status" className="mt-1 font-medium text-navy">{reviewFeedback}</p>
      </div>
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
  const { reviews, saveReview } = useFindingReviews(evidence);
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
            <Link href={careRouteHref} className="inline-flex min-h-11 items-center rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-ink hover:bg-teal-900">
              What should I do next?
            </Link>
          </div>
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
          {evidence.findings.length > 0 && (
            <ul className="grid gap-3">
              {evidence.findings.map((finding, index) => {
                const id = comparisonFindingId(evidence.comparisonId, index);
                const reviewId = findingReviewId(evidence, finding);
                return <FindingCard key={`${evidence.comparisonId}/${reviewId}`} id={id} finding={finding}
                  documents={evidence.documents} saved={!result} reviewStatus={getFindingReviewStatus(reviews, reviewId)}
                  saveReview={(status) => saveReview(reviewId, status)} />;
              })}
            </ul>
          )}
        </section>
      )}
    </section>
  );
}
