"use client";

import type { Patient } from "../../src/types/patient";
import type { MedicationContinuityAction } from "../medsafe/medication-continuity-plan.ts";
import { useMedicationContinuityPlan } from "../medsafe/use-medication-continuity-plan.ts";

const supplySteps = {
  primary: "Contact your pharmacy or healthcare professional about continued medication access.",
  alternative: "Ask a community health center or care coordinator about available medication assistance.",
};
const recordSteps = {
  primary: "Ask a pharmacist or healthcare professional to review the differing medication instructions.",
  alternative: "Ask a care coordinator or clinic for help arranging a medication review.",
};

function AccessSteps({ primary, alternative }: typeof supplySteps) {
  return (
    <dl className="mt-3 space-y-2 text-sm leading-relaxed text-slate-700">
      <div>
        <dt className="font-semibold text-navy">Suggested first step</dt>
        <dd>{primary}</dd>
      </div>
      <div>
        <dt className="font-semibold text-navy">If that doesn’t work</dt>
        <dd>{alternative}</dd>
      </div>
    </dl>
  );
}

const cards = "mt-2 grid gap-3 md:grid-cols-2";
const card = "min-w-0 rounded-xl border border-slate-200 bg-canvas p-4";

export function MedicationAccessSupportList({ concerns, showRecordDifferences = true }: {
  concerns: readonly MedicationContinuityAction[];
  showRecordDifferences?: boolean;
}) {
  const supply = concerns.filter((action) => action.source === "patient-reported-supply");
  const records = showRecordDifferences ? concerns.filter((action) => action.source === "medical-record-discrepancy") : [];
  if (!supply.length && !records.length) {
    return <p className="mt-3 text-sm text-slate-700">
      {showRecordDifferences ? "No medication access concerns are listed from saved MedSafe data." : "No medication supply concerns are listed from saved MedSafe data."}
    </p>;
  }
  return (
    <div className="mt-4 space-y-5">
      {supply.length > 0 && (
        <div>
          <h3 className="font-semibold text-navy">Medication supply</h3>
          <ul className={cards}>
            {supply.map((concern) => (
              <li key={concern.id} className={card}>
                <h4 className="font-semibold wrap-anywhere text-navy">{concern.medicationName ?? "Medication name unavailable"}</h4>
                <p className="mt-1 text-sm font-medium text-navy">{concern.concern}</p>
                <p className="mt-1 text-sm text-slate-700">
                  {concern.estimatedFullDays === 1 ? "1 full day" : `${concern.estimatedFullDays} full days`} of estimated supply. Patient-reported and unverified.
                </p>
                <AccessSteps {...supplySteps} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {records.length > 0 && (
        <div>
          <h3 className="font-semibold text-navy">Differences in medical records</h3>
          <ul className={cards}>
            {records.map((concern) => (
              <li key={concern.id} className={card}>
                <h4 className="font-semibold wrap-anywhere text-navy">{concern.medicationName ?? "Medication name unavailable"}</h4>
                <p className="mt-1 text-sm font-medium text-navy">Possible discrepancy. Unverified. Human review required.</p>
                <ul aria-label="Source records" className="mt-2 space-y-1 text-sm text-slate-700">
                  {concern.recordSources.map(({ documentId, documentName, pageNumbers, hasUnknownPage, needsSourceReview }) => (
                    <li key={documentId} className="wrap-anywhere">
                      <span className="font-medium">{documentName}</span>
                      {pageNumbers.length > 0 && ` · ${pageNumbers.length === 1 ? "Page" : "Pages"} ${pageNumbers.join(", ")}`}
                      {hasUnknownPage && (pageNumbers.length ? " · Some page numbers unavailable" : " · Page number unavailable")}
                      {needsSourceReview && " · Source details need review"}
                    </li>
                  ))}
                </ul>
                <AccessSteps {...recordSteps} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function MedicationAccessSupport(patient: Pick<Patient, "patientId" | "medications">) {
  return <MedicationAccessSupportList concerns={useMedicationContinuityPlan(patient)} showRecordDifferences={false} />;
}
