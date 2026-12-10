"use client";

import { useState } from "react";
import { conditionKey, findConditionConcept, medicationKey } from "@/src/lib/clinical-concepts";
import { readMedication } from "@/src/lib/compare-medical-documents";
import { formatRecordDate, type AnalyzedRecord, type CarePeriod } from "@/src/lib/record-analysis";
import type { Patient } from "@/src/types/patient";
import { updateLibraryDocument } from "../records/record-library";
import { cardClass, PageHeading, RecordsEmptyState } from "../records/record-ui";
import { useRecordAnalysis, useRecordLibrary } from "../records/use-record-library";

// Neutral names: patients can sort their records without saying where they received care.
export const periodLabels: Record<CarePeriod, string> = {
  before: "Earlier care",
  during: "Facility care",
  after: "Current community care",
};
const periods: CarePeriod[] = ["before", "during", "after"];

type Row = { key: string; label: string; byPeriod: Partial<Record<CarePeriod, string>> };

function rowsFor(records: readonly AnalyzedRecord[], kind: "medications" | "conditions"): Row[] {
  const rows = new Map<string, Row>();
  for (const record of records) {
    if (!record.period) continue;
    for (const item of record.items) {
      if (item.category !== kind) continue;
      if (kind === "medications") {
        const medication = readMedication(item);
        if (!medication) continue;
        const key = medicationKey(medication.name);
        const row = rows.get(key) ?? { key, label: medication.name.charAt(0).toUpperCase() + medication.name.slice(1), byPeriod: {} };
        row.byPeriod[record.period] = [medication.strength, medication.frequency].filter(Boolean).join(" ") || "Listed";
        rows.set(key, row);
      } else {
        const key = conditionKey(item.text);
        const row = rows.get(key) ?? { key, label: findConditionConcept(item.text)?.label ?? item.text, byPeriod: {} };
        row.byPeriod[record.period] = "Listed";
        rows.set(key, row);
      }
    }
  }
  return [...rows.values()];
}

function summarize(row: Row, used: CarePeriod[]) {
  const present = used.filter((period) => row.byPeriod[period]);
  const last = used.at(-1)!;
  if (present.length === used.length) {
    const values = new Set(present.map((period) => row.byPeriod[period]));
    return values.size > 1 ? { text: "Listed throughout, with different doses", attention: true } : { text: "Listed throughout", attention: false };
  }
  if (!row.byPeriod[last]) return { text: `Not listed in ${periodLabels[last].toLowerCase()}`, attention: true };
  return { text: `First listed in ${periodLabels[present[0]].toLowerCase()}`, attention: false };
}

function PeriodTable({ title, rows, used }: { title: string; rows: Row[]; used: CarePeriod[] }) {
  if (!rows.length) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <caption className="pb-2 text-left font-semibold text-navy">{title}</caption>
        <thead>
          <tr className="border-b border-slate-300 text-xs tracking-wide text-slate-600 uppercase">
            <th scope="col" className="py-2 pr-3">Item</th>
            {used.map((period) => <th key={period} scope="col" className="py-2 pr-3">{periodLabels[period]}</th>)}
            <th scope="col" className="py-2">What changed</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const summary = summarize(row, used);
            return (
              <tr key={row.key} className="border-b border-slate-200">
                <th scope="row" className="py-2 pr-3 font-semibold text-navy">{row.label}</th>
                {used.map((period) => (
                  <td key={period} className="py-2 pr-3 text-slate-700">{row.byPeriod[period] ?? <span className="text-slate-500">Not listed</span>}</td>
                ))}
                <td className={`py-2 font-semibold ${summary.attention ? "text-amber-900" : "text-slate-700"}`}>{summary.text}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function JourneyView({ patient }: { patient: Patient }) {
  const analysis = useRecordAnalysis(patient.patientId);
  const { update } = useRecordLibrary(patient.patientId);
  const [message, setMessage] = useState("");

  if (!analysis) {
    return (
      <div className="space-y-6">
        <PageHeading title="My Healthcare Journey" />
        <RecordsEmptyState patientId={patient.patientId} what="how your care changed over time" />
      </div>
    );
  }
  const used = periods.filter((period) => analysis.records.some((record) => record.period === period));
  const medications = rowsFor(analysis.records, "medications");
  const conditions = rowsFor(analysis.records, "conditions");

  return (
    <div className="space-y-6">
      <PageHeading title="My Healthcare Journey">
        <p>
          Group your records by period of care to see what stayed the same and what changed. Sorting is optional, and RENEW never asks
          why you received care in a particular place.
        </p>
      </PageHeading>

      <section className={cardClass}>
        <h2 className="text-xl font-bold text-navy">Sort your records</h2>
        <ul className="mt-4 grid gap-2">
          {analysis.records.map((record) => (
            <li key={record.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-canvas p-3">
              <div className="min-w-0">
                <p className="font-semibold wrap-anywhere text-navy">{record.title}</p>
                <p className="text-xs text-slate-600">{formatRecordDate(record.date)} · {record.name}</p>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <span className="sr-only">Period for {record.title}</span>
                <select value={record.period ?? ""} className="min-h-11 rounded-lg border border-slate-300 bg-surface px-3 text-base text-navy"
                  onChange={(event) => {
                    const period = event.currentTarget.value as CarePeriod | "";
                    const result = update((library) => updateLibraryDocument(library, record.id, { period: period || undefined }));
                    setMessage(result === "saved" ? "" : "Could not save this change in this browser.");
                  }}>
                  <option value="">Not sorted</option>
                  {periods.map((period) => <option key={period} value={period}>{periodLabels[period]}</option>)}
                </select>
              </label>
            </li>
          ))}
        </ul>
        {message && <p role="alert" className="mt-2 text-sm text-slate-700">{message}</p>}
      </section>

      <section className={cardClass}>
        <h2 className="text-xl font-bold text-navy">Across your periods of care</h2>
        {used.length < 2 ? (
          <p className="mt-2 text-sm text-slate-700">Sort records into at least two periods to compare them.</p>
        ) : (
          <div className="mt-4 space-y-6">
            <PeriodTable title="Medications" rows={medications} used={used} />
            <PeriodTable title="Conditions" rows={conditions} used={used} />
            <p className="text-xs text-slate-600">&ldquo;Not listed&rdquo; means the records from that period do not mention it. It may still have been part of your care.</p>
          </div>
        )}
      </section>
    </div>
  );
}
