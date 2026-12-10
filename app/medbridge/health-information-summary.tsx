import { useId, type ReactNode } from "react";
import { getComparisonGuidance } from "../careroute/comparison-guidance.ts";
import { findingFollowUpLabels } from "../careroute/finding-follow-up.ts";
import { getBarrierSituation } from "../components/healthcare-barrier-storage.ts";
import { comparisonFindingId, type SavedFinding } from "../handoff-intelligence/comparison-snapshot.ts";
import { findingReviewId } from "../handoff-intelligence/finding-review.ts";
import { medicationVerificationTasks } from "../medsafe/medication-verification.ts";
import type { HealthSummaryData } from "./medbridge-data.ts";

function SummarySection({ title, children }: { title: string; children: ReactNode }) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className="summary-section rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <h3 id={heading} className="text-lg font-bold text-navy">{title}</h3>
      <div className="mt-2 space-y-2 text-sm leading-relaxed text-slate-700">{children}</div>
    </section>
  );
}

function SummaryField({ label, value }: { label: string; value?: string | number }) {
  return (
    <div className="min-w-0">
      <dt className="font-semibold text-navy">{label}</dt>
      <dd className="wrap-anywhere whitespace-pre-wrap">{typeof value === "string" ? value.trim() || "Not entered" : value ?? "Not entered"}</dd>
    </div>
  );
}

const progressLabels = {
  "not-tried": "Not tried.",
  worked: "Reported that the first step worked.",
  "did-not-work": "Reported that the first step didn’t work.",
} as const;

function ComparisonSource({ name, source }: { name: string; source: SavedFinding["sources"][number] }) {
  const pageNumbers = [...source.citations, ...source.values].map(({ pageNumber }) => pageNumber);
  const pages = [...new Set(pageNumbers.filter((number) => number !== undefined))].sort((a, b) => a - b);
  const pageLabel = pages.length ? `${pages.length === 1 ? "Page" : "Pages"} ${pages.join(", ")}`
    : source.citations.length ? "Page number unavailable" : "No matching entry identified";
  const valueText = new Set(source.values.map(({ text }) => text.trim()));
  const quotes = [...new Set(source.citations.map(({ sourceText }) => sourceText.trim()))]
    .filter((quote) => !valueText.has(quote));

  return (
    <div className="space-y-1">
      <h5 className="font-semibold wrap-anywhere text-navy">{name} · {pageLabel}</h5>
      {pages.length > 0 && pageNumbers.includes(undefined) && <p>Some page numbers are unavailable.</p>}
      {source.values.length > 0 && (
        <ul className="list-disc space-y-1 ps-5">
          {source.values.map(({ text, medicationStatus, conditionStatus }, index) => (
            <li key={index} className="wrap-anywhere whitespace-pre-wrap">
              {text}{medicationStatus && ` · Recorded status ${medicationStatus}`}{conditionStatus && ` · ${conditionStatus}`}
            </li>
          ))}
        </ul>
      )}
      {quotes.map((quote) => <blockquote key={quote} className="border-l-2 border-slate-300 ps-2 wrap-anywhere whitespace-pre-wrap">{quote}</blockquote>)}
      {source.incomplete && source.citations.length > 0 && <p>Source details need extra review.</p>}
    </div>
  );
}

export function HealthInformationSummary({ data }: { data: HealthSummaryData }) {
  const { overview, conditions, medications, allergies, supplyConcerns, accessPlan } = data.healthInformation;
  const { comparison, followUps } = data;

  return (
    <>
      <SummarySection title="Patient overview">
        <dl className="summary-item grid gap-2 sm:grid-cols-2">
          <SummaryField label="Name" value={overview.name} />
          <SummaryField label="Demonstration patient ID" value={overview.patientId} />
          <SummaryField label="Age" value={overview.age} />
          <SummaryField label="Insurance information" value={overview.insuranceInformation} />
        </dl>
      </SummarySection>

      <SummarySection title="Reported medical conditions">
        {conditions.length ? (
          <ul className="list-disc space-y-1 ps-5">
            {conditions.map((condition, index) => <li key={index} className="summary-item wrap-anywhere">{condition}</li>)}
          </ul>
        ) : <p>Not entered.</p>}
      </SummarySection>

      <SummarySection title="Reported medications">
        {medications.length ? (
          <>
            <p>Patient-reported medication details and checklist progress require human verification.</p>
            <ul className="divide-y divide-slate-200">
              {medications.map((medication) => (
                <li key={medication.id} className="summary-item space-y-1 py-2">
                  <h4 className="font-semibold wrap-anywhere text-navy">{medication.name}</h4>
                  <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                    <SummaryField label="Strength" value={medication.strength} />
                    <SummaryField label="Frequency" value={medication.frequency} />
                    {medication.notes?.trim() && <SummaryField label="Notes" value={medication.notes} />}
                  </dl>
                  <p>Verification checklist: {medication.completedTasks} of {medicationVerificationTasks.length} tasks reported complete.</p>
                </li>
              ))}
            </ul>
          </>
        ) : <p>Not entered.</p>}
      </SummarySection>

      <SummarySection title="Reported allergies">
        {allergies.unknown && <p>Allergy history marked unknown.</p>}
        {allergies.entries.length > 0 ? (
          <ul className="divide-y divide-slate-200">
            {allergies.entries.map((allergy) => (
              <li key={allergy.id} className="summary-item space-y-1 py-2">
                <h4 className="font-semibold wrap-anywhere text-navy">{allergy.allergen}</h4>
                <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                  <SummaryField label="Reaction" value={allergy.reaction} />
                  <SummaryField label="Severity" value={allergy.severity} />
                </dl>
              </li>
            ))}
          </ul>
        ) : !allergies.unknown && <p>Not entered.</p>}
      </SummarySection>

      <SummarySection title="Medication supply concerns">
        {supplyConcerns.length ? (
          <>
            <p>Estimates come from saved patient-reported inputs and require verification.</p>
            <ul className="divide-y divide-slate-200">
              {supplyConcerns.map((concern) => (
                <li key={concern.id} className="summary-item space-y-1 py-2">
                  <h4 className="font-semibold wrap-anywhere text-navy">{concern.medicationName}</h4>
                  <p>{concern.concern} · {concern.estimatedFullDays} {concern.estimatedFullDays === 1 ? "full day" : "full days"} of estimated supply.</p>
                </li>
              ))}
            </ul>
          </>
        ) : <p>No concerns shown from saved supply estimates. Supply information may be incomplete.</p>}
      </SummarySection>

      <SummarySection title="Possible discrepancies requiring professional review">
        {comparison?.findings.length ? (
          <>
            <p>Document-extracted information from the latest saved comparison. These findings are unverified and require human review.</p>
            <ul className="divide-y divide-slate-200">
              {comparison.findings.map((finding, index) => {
                const findingId = findingReviewId(comparison, finding);
                const followUp = followUps[findingId];
                return (
                  <li key={findingId} className="summary-item space-y-2 py-2">
                    <h4 className="font-semibold wrap-anywhere text-navy">
                      {getComparisonGuidance(finding).title}{finding.medicationName && ` · ${finding.medicationName}`}
                    </h4>
                    <p>{finding.description}</p>
                    <ComparisonSource name={comparison.documents[0].name} source={finding.sources[0]} />
                    <ComparisonSource name={comparison.documents[1].name} source={finding.sources[1]} />
                    {followUp && <p><strong>Patient-reported follow-up</strong> · {findingFollowUpLabels[followUp]}</p>}
                    <a data-summary-screen-only href={`/handoff-intelligence#${comparisonFindingId(comparison.comparisonId, index)}`}
                      className="inline-flex min-h-11 items-center font-semibold text-teal-800 underline">View supporting evidence</a>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p>No document comparison findings are currently saved.</p>
        )}
      </SummarySection>

      <SummarySection title="Healthcare access concerns">
        {accessPlan.length ? (
          <ul className="divide-y divide-slate-200">
            {accessPlan.map(({ barrier, guidance, status }) => {
              const situation = getBarrierSituation(barrier.type, barrier.situation);
              return (
                <li key={barrier.id} className="summary-item space-y-1 py-2">
                  <h4 className="font-semibold text-navy">{barrier.type}</h4>
                  {situation && <p>{situation.label}</p>}
                  {barrier.description && <p className="wrap-anywhere whitespace-pre-wrap">{barrier.description}</p>}
                  {guidance && <p><strong>Suggested first step</strong> {guidance.primary}</p>}
                  {guidance && status === "did-not-work" && <p><strong>Alternative step</strong> {guidance.alternative}</p>}
                  {status && <p><strong>User-reported progress</strong> {progressLabels[status]}</p>}
                </li>
              );
            })}
          </ul>
        ) : <p>Not entered.</p>}
      </SummarySection>
    </>
  );
}

