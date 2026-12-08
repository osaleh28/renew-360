"use client";

import { useId, useMemo } from "react";
import {
  compareMedicalDocuments,
  type ComparisonDocument,
  type ComparisonFinding,
} from "@/src/lib/compare-medical-documents";
import {
  medicalInformationCategories,
  type ExtractedMedicalItem,
} from "@/src/lib/extract-medical-information";
import { DocumentEvidence } from "./comparison-evidence";

export type ComparisonSelection = { firstId: string; secondId: string; submitted: boolean };

const categoryLabels = new Map(medicalInformationCategories.map(({ id, label }) => [id, label]));
const findingCopy = {
  conditions: {
    heading: "Medical History Difference",
    section: "medical history",
    omissionNote: "The condition’s current status remains unknown from this comparison.",
    clarification: "Check how this condition is documented in the original medical history sections.",
  },
  medications: {
    heading: "Medication Difference",
    section: "medication list",
    omissionNote: "Current use of this medication still needs verification.",
    clarification: "Confirm the medication details in each original record.",
  },
  allergies: {
    heading: "Allergy Difference",
    section: "allergy information",
    omissionNote: "The current allergy history still needs verification.",
    clarification: "Confirm the allergy statements and any reactions listed in each original record.",
  },
  "follow-up": {
    heading: "Follow-up Difference",
    section: "follow-up instructions",
    omissionNote: "The current follow-up plan still needs verification.",
    clarification: "Confirm the follow-up instructions and timing in each original record.",
  },
};
const listFormat = new Intl.ListFormat("en-US", { style: "long", type: "conjunction" });

function documentTitle(name: string) {
  return name.replace(/\.(?:pdf|jpe?g|png)(?=$| \(selection \d+\)$)/i, "")
    .replace(/_+/g, " ")
    .trim() || name;
}

function sharedConditions(document: ComparisonDocument, other: ComparisonDocument) {
  const comparable = (item: ExtractedMedicalItem) =>
    item.category === "conditions" && item.method !== "OCR" && item.reviewReasons.length === 0;
  const keyFor = (item: ExtractedMedicalItem) =>
    item.text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim().replace(/[.;:]+$/, "");
  const otherKeys = new Set(other.items.filter(comparable).map(keyFor));
  const matches = new Map<string, ExtractedMedicalItem>();
  for (const item of document.items.filter(comparable)) {
    const key = keyFor(item);
    if (otherKeys.has(key) && !matches.has(key)) matches.set(key, item);
  }
  return [...matches.values()];
}

function quotedEntries(items: readonly ExtractedMedicalItem[]) {
  return [...new Set(items.map(({ text }) => "“" + text.replace(/\s+/g, " ").trim() + "”"))];
}

function DocumentSummary({ title, items }: {
  title: string;
  items: readonly ExtractedMedicalItem[];
}) {
  const phrases = quotedEntries(items);
  return (
    <li>
      <strong>{title}</strong>
      {phrases.length > 0 && " lists"}
      {phrases.length > 0 ? (
        <ul className="mt-1 list-[circle] space-y-0.5 pl-5 marker:text-teal-700">
          {phrases.map((phrase) => <li key={phrase}>{phrase}</li>)}
        </ul>
      ) : (
        <p className="text-slate-600">Not identified in extracted information.</p>
      )}
    </li>
  );
}

function FindingCard({ finding, first, second, coverage }: {
  finding: ComparisonFinding;
  first: ComparisonDocument;
  second: ComparisonDocument;
  coverage: ReturnType<typeof compareMedicalDocuments>["coverage"];
}) {
  const copy = findingCopy[finding.category];
  const firstTitle = documentTitle(first.name);
  const secondTitle = documentTitle(second.name);
  const firstItems = finding.document1.items;
  const secondItems = finding.document2.items;
  const unreliable = coverage.some(({ unavailable, uncertain }) =>
    unavailable.includes(finding.category) || uncertain.includes(finding.category),
  ) || [...firstItems, ...secondItems].some((item) => item.method === "OCR" || item.reviewReasons.length > 0);
  const useConditionContext = !unreliable && finding.category === "conditions" && finding.type === "present-in-one";
  const firstContext = useConditionContext ? sharedConditions(first, second) : [];
  const secondContext = useConditionContext ? sharedConditions(second, first) : [];
  const missingTitle = firstItems.length ? secondTitle : firstTitle;
  const omittedPhrases = quotedEntries(firstItems.length ? firstItems : secondItems);

  return (
    <li className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="text-sm font-semibold text-navy">{copy.heading}</h5>
        <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-900">Needs Verification</span>
      </div>
      {unreliable ? (
        <p className="mt-3 text-sm leading-relaxed wrap-anywhere text-navy">
          Unable to compare reliably. Review the source information from <strong>{firstTitle}</strong> and <strong>{secondTitle}</strong>.
        </p>
      ) : (
        <>
          <p className="mt-3 text-sm text-navy">The medical records contain different information.</p>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed wrap-anywhere text-navy marker:text-teal-700">
            <DocumentSummary title={firstTitle} items={[...firstContext, ...firstItems]} />
            <DocumentSummary title={secondTitle} items={[...secondContext, ...secondItems]} />
          </ul>
        </>
      )}
      <div className="mt-4 space-y-1 text-sm leading-relaxed wrap-anywhere text-slate-700">
        <p className="font-semibold text-navy">What this means</p>
        <p>
          {!unreliable && finding.type === "present-in-one" ? (
            <>
              {listFormat.format(omittedPhrases)} {omittedPhrases.length === 1 ? "was" : "were"} not identified in{" "}
              <strong>{missingTitle}</strong>’s extracted {copy.section}. {copy.omissionNote}
            </>
          ) : copy.clarification}
        </p>
      </div>
      <details className="mt-3 border-t border-slate-200 pt-1">
        <summary className="w-fit cursor-pointer rounded-sm py-3 text-sm font-semibold text-teal-800">
          View Supporting Evidence
        </summary>
        <div className="grid gap-2 md:grid-cols-2">
          <DocumentEvidence title={firstTitle} documentId={first.id} evidence={finding.document1} context={firstContext} />
          <DocumentEvidence title={secondTitle} documentId={second.id} evidence={finding.document2} context={secondContext} />
        </div>
      </details>
    </li>
  );
}

export function DocumentComparison({ documents, selection, onSelectionChange }: {
  documents: readonly ComparisonDocument[];
  selection: ComparisonSelection;
  onSelectionChange: (selection: ComparisonSelection) => void;
}) {
  const headingId = useId();
  const hasEnoughDocuments = documents.length >= 2;
  const first = documents.find(({ id }) => id === selection.firstId);
  const second = documents.find(({ id }) => id === selection.secondId);
  const canCompare = Boolean(first && second && first.id !== second.id);
  const result = useMemo(
    () => selection.submitted && first && second && first.id !== second.id
      ? compareMedicalDocuments(first, second)
      : null,
    [selection.submitted, first, second],
  );
  const selectClass = "min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy";

  return (
    <section aria-labelledby={headingId} className="mt-6 border-t border-slate-200 pt-5">
      <h3 id={headingId} className="font-semibold text-navy">Document Comparison</h3>
      <p className="mt-1 text-sm text-slate-600" role="status">
        {hasEnoughDocuments
          ? "Choose two processed documents to compare."
          : "Read and extract medical information from at least two uploaded documents to compare them."}
      </p>
      <form
        className="mt-3 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (canCompare) onSelectionChange({ ...selection, submitted: true });
        }}
      >
        {hasEnoughDocuments && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-2.5 text-sm font-medium text-navy">
              Document 1
              <select
                value={selection.firstId}
                onChange={(event) => onSelectionChange({ ...selection, firstId: event.target.value, submitted: false })}
                className={selectClass}
              >
                <option value="">Select Document 1</option>
                {documents.map(({ id, name }) => (
                  <option key={id} value={id} disabled={id === selection.secondId}>{name}</option>
                ))}
              </select>
            </label>
            <label className="grid min-w-0 gap-2.5 text-sm font-medium text-navy">
              Document 2
              <select
                value={selection.secondId}
                onChange={(event) => onSelectionChange({ ...selection, secondId: event.target.value, submitted: false })}
                className={selectClass}
              >
                <option value="">Select Document 2</option>
                {documents.map(({ id, name }) => (
                  <option key={id} value={id} disabled={id === selection.firstId}>{name}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        <button
          type="submit"
          disabled={!canCompare}
          className="min-h-11 rounded-lg bg-teal-800 px-3 text-sm font-semibold text-white enabled:hover:bg-teal-900 disabled:opacity-60"
        >
          Compare Documents
        </button>
      </form>

      {first && second && result && (
        <section className="mt-5 space-y-3">
          <h4 className="font-semibold text-navy">Potential Discrepancies</h4>
          <p role="status" className="text-sm font-semibold text-navy">
            {result.findings.length} potential {result.findings.length === 1 ? "difference" : "differences"} identified
          </p>
          <p className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm leading-relaxed text-teal-900">
            These findings represent differences between documents and are not confirmed clinical errors. Review the original records with a qualified healthcare professional.
          </p>
          {result.coverage.map(({ documentId, unavailable, uncertain }) => {
            if (!unavailable.length && !uncertain.length) return null;
            const title = documentTitle(documentId === first.id ? first.name : second.name);
            return (
              <div key={documentId} className="rounded-lg border border-slate-200 bg-white p-3 text-sm wrap-anywhere text-slate-700">
                <p className="font-semibold text-navy">Unable to compare reliably</p>
                <p className="mt-1 font-medium text-navy">{title}</p>
                {unavailable.length > 0 && (
                  <p className="mt-1">No usable extracted information for {listFormat.format(unavailable.map((category) => categoryLabels.get(category) ?? category))}.</p>
                )}
                {uncertain.length > 0 && (
                  <p className="mt-1">Review source details for {listFormat.format(uncertain.map((category) => categoryLabels.get(category) ?? category))}.</p>
                )}
              </div>
            );
          })}
          {result.findings.length > 0 && (
            <ul className="grid gap-3">
              {result.findings.map((finding, index) => (
                <FindingCard
                  key={finding.category + "-" + index}
                  finding={finding}
                  first={first}
                  second={second}
                  coverage={result.coverage}
                />
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  );
}
