import { useId, type ReactNode } from "react";
import { medicationVerificationTasks } from "../medsafe/medication-verification.ts";
import type { HealthSummaryData } from "./medbridge-data.ts";

function SummarySection({ title, children }: { title: string; children: ReactNode }) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className="summary-section rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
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

export function HealthInformationSummary({ data }: { data: HealthSummaryData }) {
  const { overview, conditions, medications, allergies, supplyConcerns } = data.healthInformation;

  return (
    <>
      <SummarySection title="Patient overview">
        <dl className="summary-item grid gap-2 sm:grid-cols-2">
          <SummaryField label="Name" value={overview.name} />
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


    </>
  );
}

