"use client";

import { useId } from "react";
import { medicalInformationCategories } from "@/src/lib/extract-medical-information";
import type { UnifiedMedicalEvidence, UnifiedMedicalFinding } from "@/src/lib/unify-medical-information";
import { AiReadProgress } from "./ai-read-progress";
import { getUnifiedDocumentData } from "./unified-summary-data";

const methodLabels: Record<UnifiedMedicalFinding["method"], string> = {
  "rule-based": "Rules",
  AI: "AI",
  both: "Both",
};

function pageLabel(page?: number) {
  return page === undefined ? "Unnumbered source" : `Page ${page}`;
}

function SourceQuote({ evidence }: { evidence: UnifiedMedicalEvidence }) {
  const { pageNumber, method, sourceText } = evidence;
  return (
    <figure>
      <figcaption className="text-xs font-medium text-slate-700">
        {pageLabel(pageNumber)} · {method === "AI-assisted" ? "AI" : `Rules (${method})`}
      </figcaption>
      <blockquote className="mt-1 border-l-2 border-teal-600 pl-3 text-sm wrap-anywhere whitespace-pre-wrap text-slate-700">
        {sourceText}
      </blockquote>
    </figure>
  );
}

function Finding({ item }: { item: UnifiedMedicalFinding }) {
  const [firstCitation, ...additionalCitations] = item.evidence;
  const pages = [...new Set(item.evidence.map(({ pageNumber }) => pageLabel(pageNumber)))];
  const statuses = [item.conditionStatus, item.medicationStatus && `Medication status: ${item.medicationStatus}`].filter(Boolean);
  return (
    <div className="min-w-0 rounded-lg border border-slate-200 bg-surface p-3">
      <p className="text-sm font-semibold wrap-anywhere whitespace-pre-wrap text-navy">{item.text}</p>
      <p className="mt-1 text-xs leading-relaxed text-slate-700">
        {methodLabels[item.method]} · {pages.join(", ")} · Human verification required
      </p>
      {statuses.length > 0 && <p className="mt-1 text-xs text-slate-700">{statuses.join(" · ")}</p>}
      {item.reviewReasons.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-700">
          {item.reviewReasons.map((reason) => <li key={reason}>{reason}</li>)}
        </ul>
      )}
      {firstCitation && (
        <div className="mt-2">
          <p className="mb-1 text-xs font-semibold text-navy">Supporting quotation</p>
          <SourceQuote evidence={firstCitation} />
        </div>
      )}
      {additionalCitations.length > 0 && (
        <details className="mt-2">
          <summary className="w-fit cursor-pointer rounded-sm py-1 text-sm font-semibold text-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
            Additional supporting quotations ({additionalCitations.length})
          </summary>
          <div className="mt-2 grid gap-3">
            {additionalCitations.map((citation) => <SourceQuote key={JSON.stringify(citation)} evidence={citation} />)}
          </div>
        </details>
      )}
    </div>
  );
}

type SummaryState = ReturnType<typeof getUnifiedDocumentData>;
type SummarySource = Parameters<typeof getUnifiedDocumentData>[0];

// Shown in this order under each document, in the words people use for them.
const summaryCategories: readonly { id: (typeof medicalInformationCategories)[number]["id"]; label: string }[] = [
  { id: "medications", label: "Medications" },
  { id: "allergies", label: "Allergies" },
  { id: "conditions", label: "Diagnoses" },
  { id: "follow-up", label: "Follow-up Instructions" },
];

/** The summary of one document, shown inside its card once it has been analyzed. */
export function DocumentMedicalSummary({ document }: { document: SummarySource }) {
  const headingId = useId();
  const summary = getUnifiedDocumentData(document);
  if (!summary.ranRules && summary.aiStatus === "idle") return null;

  return (
    <section aria-labelledby={headingId} className="mt-3 min-w-0 border-t border-slate-200 pt-3">
      <h4 id={headingId} className="font-semibold text-navy">Medical Information Summary</h4>
      <SummaryFindings summary={summary} />
    </section>
  );
}

function SummaryFindings({ summary }: { summary: SummaryState }) {
  const { result, aiStatus, ranRules } = summary;
  const aiFinished = aiStatus === "ready" || aiStatus === "empty";
  // The sorted results appear once, after RENEW's reader and the AI read have both finished
  // (or the AI read could not run), so they never change in front of the person.
  const analyzing = ranRules && (aiStatus === "idle" || aiStatus === "confirming" || aiStatus === "processing");
  const hasRun = !analyzing && (ranRules || aiFinished);

  return (
    <>
      <div role="status" className="mt-3 space-y-1 text-sm text-slate-700">
        {!ranRules && aiStatus !== "processing" && <p>Choose <strong>Analyze Medical Document</strong> to see what RENEW finds.</p>}
        {(analyzing || (!ranRules && aiStatus === "processing")) && <AiReadProgress />}
        {aiStatus === "ready" && <p>Read by RENEW and AI. Please check every finding against your records.</p>}
        {aiStatus === "empty" && <p>The AI read found no conditions, medications, allergies, or follow-up steps it could confirm with a quote from this document.</p>}
        {aiStatus === "error" && <p>The AI read isn’t available right now. {ranRules && "Results from RENEW’s own reader are below."}</p>}
        {hasRun && <p>Empty categories only indicate that extraction found no items to show.</p>}
      </div>

      {hasRun && result.medicationDoseConflicts.length > 0 && (
        <section className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <h4 className="font-semibold">Extraction method disagreement</h4>
          <p className="mt-1">The methods reported different medication doses from this document. Check the quoted evidence before treating a difference as a medical-record discrepancy.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {result.medicationDoseConflicts.map(([first, second], index) => (
              <li key={index} className="wrap-anywhere">
                {methodLabels[first.method]} reported {first.text}. {methodLabels[second.method]} reported {second.text}.
              </li>
            ))}
          </ul>
        </section>
      )}

      {hasRun && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {summaryCategories.map(({ id, label }) => {
            const items = result.items.filter(({ category }) => category === id);
            return (
              <section key={id} className="min-w-0 rounded-lg border border-slate-200 bg-canvas p-3">
                <h4 className="text-sm font-semibold text-navy">{label}</h4>
                {items.length > 0 ? (
                  <ul className="mt-2 grid gap-2">
                    {items.map((item) => (
                      <li key={JSON.stringify(item)}>
                        <Finding item={item} />
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 text-sm text-slate-600">No extracted findings to show.</p>}
              </section>
            );
          })}
        </div>
      )}

      {hasRun && result.needsReview.length > 0 && (
        <section className="mt-4 border-t border-slate-200 pt-4">
          <h4 className="font-semibold text-navy">Needs Human Review</h4>
          <p className="mt-1 text-sm text-slate-700">AI found the quoted text. A reviewer must verify each proposed interpretation before using it.</p>
          <ul className="mt-2 grid gap-2">
            {result.needsReview.map((item) => (
              <li key={JSON.stringify(item)} className="rounded-lg border border-slate-200 bg-canvas p-3">
                <p className="text-sm font-semibold text-navy">{summaryCategories.find(({ id }) => id === item.category)?.label}</p>
                <p className="mt-1 text-sm wrap-anywhere text-slate-700">Proposed interpretation: {item.proposedValue}</p>
                <p className="my-2 text-xs text-slate-700">
                  Human verification required · {item.reason === "incomplete-interpretation" ? "Documented details may be missing" : "The proposed value is uncertain"}
                </p>
                <SourceQuote evidence={item} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
