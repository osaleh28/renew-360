"use client";

import { useHealthInformationStorage } from "../components/use-health-information-storage.ts";
import { medicationIssuesStorageKey, readMedicationIssues, type MedicationIssuesSnapshot } from "./medication-issues.ts";

const pageLabel = (page?: number) => page === undefined ? "Page number unavailable" : `Page ${page}`;

export function MedicationIssuesList({ snapshot }: { snapshot?: MedicationIssuesSnapshot }) {
  if (!snapshot?.issues.length) {
    return (
      <p className="mt-4 rounded-xl border border-slate-200 bg-canvas p-4 text-sm text-slate-700">
        {snapshot ? "No supported medication issues were found in the latest saved comparison."
          : "No medication issues are saved in this browser. Use Compare My Records to review two fictional records for possible differences."}
      </p>
    );
  }

  return (
    <>
      <p className="mt-3 text-sm text-slate-700">
        These excerpts come from the latest completed comparison saved in this browser. Open Compare My Records to review the original records. If the uploads are gone, upload both fictional records and compare them again.
      </p>
      <ul className="mt-4 grid gap-3">
        {snapshot.issues.map((issue, index) => (
          <li key={`${snapshot.comparisonId}-${index}`} className="min-w-0 rounded-xl border border-slate-200 bg-canvas p-4">
            <h3 className="font-semibold wrap-anywhere text-navy">{issue.medicationName ?? "Medication difference"}</h3>
            <p className="mt-1 text-sm font-semibold text-teal-900">Possible discrepancy · Unverified · Human review required</p>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {issue.sources.map((source, side) => (
                <div key={source.documentId} className="min-w-0 rounded-lg border border-slate-200 bg-white p-3">
                  <h4 className="text-sm font-semibold wrap-anywhere text-navy">{snapshot.documents[side].name}</h4>
                  <ul className="mt-2 space-y-2">
                    {source.values.map(({ text, pageNumber, medicationStatus }, itemIndex) => (
                      <li key={itemIndex} className="text-sm wrap-anywhere text-navy">
                        <p className="whitespace-pre-wrap">{text}</p>
                        <p className="text-xs text-slate-700">{pageLabel(pageNumber)}{medicationStatus && ` · Medication status: ${medicationStatus}`}</p>
                      </li>
                    ))}
                  </ul>
                  {source.needsSourceReview && <p className="mt-2 text-xs text-slate-700">Source details need extra review.</p>}
                  <details className="mt-2">
                    <summary className="min-h-11 w-fit cursor-pointer rounded-sm py-2 text-sm font-semibold text-teal-800">
                      Supporting quotations
                    </summary>
                    <div className="space-y-3">
                      {source.citations.map(({ pageNumber, method, sourceText }, citationIndex) => (
                        <figure key={citationIndex}>
                          <figcaption className="text-xs font-medium text-slate-700">{pageLabel(pageNumber)} · {method}</figcaption>
                          <blockquote className="mt-1 border-l-2 border-teal-600 pl-3 text-sm wrap-anywhere whitespace-pre-wrap text-slate-700">
                            {sourceText}
                          </blockquote>
                        </figure>
                      ))}
                    </div>
                  </details>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export function MedicationIssues({ patientId }: { patientId: string }) {
  const { snapshot } = useHealthInformationStorage(medicationIssuesStorageKey(patientId));
  return <MedicationIssuesList snapshot={readMedicationIssues(snapshot, patientId)} />;
}
