import { useId, type ReactNode } from "react";
import { listStatusText } from "../components/list-status.ts";
import { enteredMatchLabels, type EnteredMatch, type YourListCheck } from "../../src/lib/your-list-check.ts";
import type { HealthSummaryData } from "./medbridge-data.ts";

const matchStyles: Record<EnteredMatch, string> = {
  matches: "border-teal-700 bg-teal-50 text-teal-900",
  differs: "border-amber-300 bg-amber-50 text-amber-900",
  "not-in-records": "border-slate-300 text-slate-700",
};

/** How an entered item compares with the records, once there are records to compare with. */
function MatchTag({ match }: { match?: EnteredMatch }) {
  return match ? <span className={`ms-2 inline-block rounded-full border px-2 text-xs font-semibold ${matchStyles[match]}`}>{enteredMatchLabels[match]}</span> : null;
}

function SummarySection({ title, children }: { title: string; children: ReactNode }) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className="summary-section rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
      <h3 id={heading} className="text-lg font-bold text-navy">{title}</h3>
      <div className="mt-2 space-y-2 text-sm leading-relaxed text-slate-700">{children}</div>
    </section>
  );
}

/** "1985-03-04" as "March 4, 1985", read as a calendar date so time zones cannot shift the day. */
function formatBirthDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
}

function SummaryField({ label, value }: { label: string; value?: string | number }) {
  return (
    <div className="min-w-0">
      <dt className="font-semibold text-navy">{label}</dt>
      <dd className="wrap-anywhere whitespace-pre-wrap">{typeof value === "string" ? value.trim() || "Not entered" : value ?? "Not entered"}</dd>
    </div>
  );
}

export function HealthInformationSummary({ data, matches }: { data: HealthSummaryData; matches?: YourListCheck }) {
  const { overview, conditions, medications, allergies, conditionsStatus, medicationsStatus } = data.healthInformation;
  const allergyStatus = allergies.none ? "none" : allergies.unknown ? "unknown" : undefined;

  return (
    <>
      <SummarySection title="Patient overview">
        <dl className="summary-item grid gap-2 sm:grid-cols-2">
          <SummaryField label="Name" value={overview.name} />
          <SummaryField label="Date of birth" value={overview.dateOfBirth && formatBirthDate(overview.dateOfBirth)} />
          <SummaryField label="Age" value={overview.age} />
          <SummaryField label="Insurance information" value={overview.insurance} />
        </dl>
      </SummarySection>

      <SummarySection title="Reported medical conditions">
        {conditions.length ? (
          <ul className="list-disc space-y-1 ps-5">
            {conditions.map((condition, index) => <li key={index} className="summary-item wrap-anywhere">{condition}<MatchTag match={matches?.conditions[index]} /></li>)}
          </ul>
        ) : <p>{listStatusText(conditionsStatus, "No medical conditions") ?? "Not entered"}.</p>}
      </SummarySection>

      <SummarySection title="Reported medications">
        {medications.length ? (
          <>
            <p>Patient-reported medication details require human verification.</p>
            <ul className="divide-y divide-slate-200">
              {medications.map((medication, index) => (
                <li key={medication.id} className="summary-item space-y-1 py-2">
                  <h4 className="font-semibold wrap-anywhere text-navy">{medication.name}<MatchTag match={matches?.medications[index]} /></h4>
                  <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                    <SummaryField label="Strength" value={medication.strength} />
                    <SummaryField label="Frequency" value={medication.frequency} />
                    {medication.notes?.trim() && <SummaryField label="Notes" value={medication.notes} />}
                  </dl>
                </li>
              ))}
            </ul>
          </>
        ) : <p>{listStatusText(medicationsStatus, "No medications") ?? "Not entered"}.</p>}
      </SummarySection>

      <SummarySection title="Reported allergies">
        {allergies.unknown && allergies.entries.length > 0 && <p>Marked not sure / unknown.</p>}
        {allergies.entries.length > 0 ? (
          <ul className="divide-y divide-slate-200">
            {allergies.entries.map((allergy, index) => (
              <li key={allergy.id} className="summary-item space-y-1 py-2">
                <h4 className="font-semibold wrap-anywhere text-navy">{allergy.allergen}<MatchTag match={matches?.allergies[index]} /></h4>
                <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                  <SummaryField label="Reaction" value={allergy.reaction} />
                  <SummaryField label="Severity" value={allergy.severity} />
                </dl>
              </li>
            ))}
          </ul>
        ) : <p>{listStatusText(allergyStatus, "No known allergies") ?? "Not entered"}.</p>}
      </SummarySection>



    </>
  );
}

