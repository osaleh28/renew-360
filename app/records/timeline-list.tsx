"use client";

import type { TimelineEntry, TimelineEvent } from "@/src/lib/health-timeline";
import { formatRecordDate } from "@/src/lib/record-analysis";

const eventIcons: Record<TimelineEvent["kind"], string> = {
  "first-listed": "+",
  changed: "↕",
  "not-listed": "−",
  lab: "◆",
  "allergy-conflict": "!",
};

export function TimelineList({ entries, onDateChange }: {
  entries: readonly TimelineEntry[];
  onDateChange?: (documentId: string, date: string) => void;
}) {
  return (
    <ol className="relative ml-3 border-l border-teal-700/50">
      {entries.map((entry) => (
        <li key={entry.documentId} className="relative mb-6 pl-6 last:mb-0">
          <span aria-hidden="true" className="absolute top-1 -left-[7px] size-3.5 rounded-full border-2 border-teal-600 bg-surface shadow-[0_0_10px_rgb(92_214_169/0.7)]" />
          <p className="font-display text-sm font-bold tracking-wide text-teal-900 uppercase">
            {entry.date ? formatRecordDate(entry.date) : "Date not found"}
          </p>
          <h3 className="mt-0.5 font-semibold wrap-anywhere text-navy">{entry.name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
            {entry.dateBasis && <span>Date {entry.dateBasis}{entry.dateSource ? `: “${entry.dateSource}”` : ""}</span>}
            {onDateChange && (
              <label className="inline-flex items-center gap-2">
                <span>{entry.date ? "Change date" : "Add the date"}</span>
                <input type="date" defaultValue={entry.dateBasis === "entered by you" ? entry.date : ""} aria-label={`Date for ${entry.name}`}
                  onChange={(event) => onDateChange(entry.documentId, event.currentTarget.value)}
                  className="min-h-9 rounded-md border border-slate-300 bg-surface px-2 text-sm text-navy" />
              </label>
            )}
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
        </li>
      ))}
    </ol>
  );
}
