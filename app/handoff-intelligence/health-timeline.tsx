"use client";

import { useId, useMemo, useState } from "react";
import { buildHealthTimeline, type TimelineDocument, type TimelineEvent } from "@/src/lib/health-timeline";
import type { DocumentComparisonSource } from "./document-comparison-data";
import type { AnalyzeForComparison } from "./document-comparison-workflow";

type Analysis = Pick<TimelineDocument, "items" | "sections">;

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

const eventIcons: Record<TimelineEvent["kind"], string> = {
  "first-listed": "+",
  changed: "↕",
  "not-listed": "−",
  lab: "◆",
  "allergy-conflict": "!",
};

type BuildState =
  | { status: "idle" }
  | { status: "building"; name: string }
  | { status: "ready" }
  | { status: "error"; message: string };

export function HealthTimeline({ documents, getAnalyzer }: {
  documents: readonly DocumentComparisonSource[];
  getAnalyzer: (id: string) => AnalyzeForComparison | undefined;
}) {
  const headingId = useId();
  const [state, setState] = useState<BuildState>({ status: "idle" });
  const [analyses, setAnalyses] = useState(new Map<string, Analysis>());
  const [dates, setDates] = useState<Record<string, string>>({});

  const entries = useMemo(() => {
    if (state.status !== "ready") return [];
    return buildHealthTimeline(documents.flatMap(({ id, name }) => {
      const analysis = analyses.get(id);
      return analysis ? [{ id, name, items: analysis.items, sections: analysis.sections, date: dates[id] || undefined }] : [];
    }));
  }, [state.status, documents, analyses, dates]);

  async function build() {
    const next = new Map<string, Analysis>();
    for (const document of documents) {
      if (document.items && document.sections?.some(({ text }) => text.trim())) {
        next.set(document.id, { items: document.items, sections: document.sections });
        continue;
      }
      setState({ status: "building", name: document.name });
      try {
        const analysis = await getAnalyzer(document.id)?.(() => {});
        if (!analysis) throw new Error("Reader unavailable.");
        next.set(document.id, analysis);
      } catch {
        setState({ status: "error", message: `Could not read ${document.name}. Remove it or try again.` });
        return;
      }
    }
    setAnalyses(next);
    setState({ status: "ready" });
  }

  const canBuild = documents.length >= 2 && state.status !== "building";
  const attention = entries.reduce((count, { events }) => count + events.filter(({ attention }) => attention).length, 0);

  return (
    <section id="health-timeline" aria-labelledby={headingId} className="mt-6 scroll-mt-4 border-t border-slate-200 pt-5">
      <h3 id={headingId} className="font-semibold text-navy">My Health Timeline</h3>
      <p className="mt-1 text-sm text-slate-600">
        Upload records from different dates, such as an intake exam, clinic visits, lab reports, and your release summary. RENEW puts them in
        order and shows when medications, diagnoses, allergies, and results changed.
      </p>
      <button type="button" disabled={!canBuild} onClick={() => void build()}
        className="mt-3 min-h-11 rounded-lg bg-teal-800 px-4 text-sm font-semibold text-ink enabled:hover:bg-teal-900 disabled:opacity-60">
        {state.status === "ready" ? "Rebuild timeline" : `Build timeline from ${documents.length >= 2 ? `all ${documents.length}` : "uploaded"} records`}
      </button>
      <p role="status" className="mt-2 text-sm font-semibold wrap-anywhere text-navy">
        {documents.length < 2 && "Upload at least two records to build a timeline."}
        {state.status === "building" && `Reading ${state.name}…`}
        {state.status === "ready" && `${entries.length} records in order · ${attention} ${attention === 1 ? "change needs" : "changes need"} attention`}
      </p>
      {state.status === "error" && <p role="alert" className="mt-2 text-sm text-slate-700">{state.message}</p>}

      {entries.length > 0 && (
        <ol className="relative mt-5 ml-3 border-l border-teal-700/50">
          {entries.map((entry) => (
            <li key={entry.documentId} className="relative mb-6 pl-6 last:mb-0">
              <span aria-hidden="true" className="absolute top-1 -left-[7px] size-3.5 rounded-full border-2 border-teal-800 bg-ink shadow-[0_0_10px_rgb(212_175_55/0.6)]" />
              <p className="font-display text-sm font-bold tracking-wide text-teal-900 uppercase">
                {entry.date ? dateFormat.format(new Date(entry.date + "T00:00:00Z")) : "Date not found"}
              </p>
              <h4 className="mt-0.5 font-semibold wrap-anywhere text-navy">{entry.name}</h4>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                {entry.dateBasis && <span>Date {entry.dateBasis}{entry.dateSource ? `: “${entry.dateSource}”` : ""}</span>}
                <label className="inline-flex items-center gap-2">
                  <span>{entry.date ? "Change date" : "Add the date"}</span>
                  <input type="date" value={dates[entry.documentId] ?? ""} aria-label={`Date for ${entry.name}`}
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      setDates((current) => ({ ...current, [entry.documentId]: value }));
                    }}
                    className="min-h-9 rounded-md border border-slate-300 bg-surface px-2 text-sm text-navy" />
                </label>
              </div>
              {entry.events.length > 0 ? (
                <ul className="mt-2 grid gap-1.5">
                  {entry.events.map((event, index) => (
                    <li key={index} className={`flex gap-2 rounded-lg border px-3 py-2 text-sm ${event.attention ? "border-amber-300 bg-amber-50 text-amber-950" : "border-slate-200 bg-canvas text-slate-700"}`}>
                      <span aria-hidden="true" className="w-4 shrink-0 text-center font-bold text-teal-900">{eventIcons[event.kind]}</span>
                      <span className="min-w-0 wrap-anywhere">{event.text}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-700">No changes from earlier records.</p>
              )}
              {(entry.conditions.length > 0 || entry.medications.length > 0) && (
                <details className="mt-2 text-sm">
                  <summary className="w-fit cursor-pointer py-1 font-semibold text-teal-800">What this record lists</summary>
                  <dl className="mt-1 grid gap-2 text-slate-700 sm:grid-cols-2">
                    {entry.conditions.length > 0 && <div><dt className="font-semibold text-navy">Conditions</dt><dd>{entry.conditions.join(", ")}</dd></div>}
                    {entry.medications.length > 0 && <div><dt className="font-semibold text-navy">Medications</dt><dd>{entry.medications.join(", ")}</dd></div>}
                  </dl>
                </details>
              )}
            </li>
          ))}
        </ol>
      )}
      {entries.length > 0 && (
        <p className="mt-4 text-xs text-slate-600">
          Built from the uploaded files only, and kept in this browser tab. A medication or diagnosis that is not listed in a later record
          may still be current.
        </p>
      )}
    </section>
  );
}
