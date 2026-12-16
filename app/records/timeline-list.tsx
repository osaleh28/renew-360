"use client";

import { useState } from "react";
import type { TimelineEntry, TimelineEvent, TimelineEventStatus } from "@/src/lib/health-timeline";
import { formatRecordDate } from "@/src/lib/record-analysis";
import { CategoryIcon, type IconCategory } from "./category-icons";

// The health timeline as a stream of events, newest first. Each event shows the five things a person
// needs: when it happened, which record says so, what was documented, why it matters, and whether it
// still needs to be verified or followed up.

type Filter = "all" | TimelineEvent["category"];

const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "medications", label: "Meds" },
  { value: "conditions", label: "Diagnoses" },
  { value: "allergies", label: "Allergies" },
  { value: "labs", label: "Labs" },
  { value: "follow-up", label: "Follow-up" },
];

const iconFor: Record<TimelineEvent["category"], IconCategory> = {
  medications: "medications", conditions: "diagnoses", allergies: "allergies", labs: "labs", "follow-up": "follow-up",
};

const statusStyles: Record<TimelineEventStatus, { label: string; badge: string; icon: string }> = {
  "needs-verification": { label: "Needs verification", badge: "bg-orange-50 text-orange-800", icon: "text-orange-700" },
  "completion-unknown": { label: "Completion unknown", badge: "bg-sky-50 text-sky-800", icon: "text-sky-700" },
};

type Row = { key: string; entry: TimelineEntry; event?: TimelineEvent; firstOfRecord: boolean };

function Chevron({ open }: { open: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      className={`size-5 transition-transform ${open ? "rotate-180" : ""}`}><path d="m6 9 6 6 6-6" /></svg>
  );
}

function Tile({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className="rounded-2xl bg-canvas px-5 py-4">
      <p className={`font-display text-3xl font-bold ${tone}`}>{value}</p>
      <p className="text-slate-700">{label}</p>
    </div>
  );
}

export function TimelineList({ entries, onDateChange }: {
  entries: readonly TimelineEntry[];
  onDateChange?: (documentId: string, date: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  // Medications, diagnoses and allergies that need verifying start open; the rest, labs included, open on request.
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());

  const rows: Row[] = [...entries].reverse().flatMap((entry): Row[] => entry.events.length
    ? entry.events.map((event, index) => ({ key: `${entry.documentId}:${index}`, entry, event, firstOfRecord: index === 0 }))
    : [{ key: entry.documentId, entry, firstOfRecord: true }]);
  const events = rows.flatMap(({ event }) => event ? [event] : []);
  const shown = rows.filter(({ event }) => filter === "all" || event?.category === filter);

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Tile value={events.filter(({ status }) => status === "needs-verification").length} label="Need verification" tone="text-orange-700" />
        <Tile value={events.filter(({ status }) => status === "completion-unknown").length} label="Follow-up" tone="text-sky-700" />
        <Tile value={entries.length} label="Source records" tone="text-teal-800" />
      </div>

      <div role="group" aria-label="Show events" className="mt-5 flex flex-wrap gap-1">
        {filters.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}
            className={`min-h-11 rounded-full px-4 font-semibold ${filter === value ? "bg-canvas text-navy" : "text-slate-500 hover:text-navy"}`}>
            {label}
          </button>
        ))}
      </div>

      {shown.length === 0 && <p className="mt-4 text-slate-700">Nothing in this category yet.</p>}
      <ol className="mt-4">
        {shown.map(({ key, entry, event, firstOfRecord }) => {
          const status = event?.status ? statusStyles[event.status] : undefined;
          const open = toggled.has(key) !== Boolean(event?.status === "needs-verification" && event.category !== "labs");
          const detailsId = `timeline-${key.replace(/[^\w-]/g, "-")}`;
          return (
            <li key={key} className="group relative grid grid-cols-[2.5rem_1fr] gap-x-3 pb-6 last:pb-0">
              <span aria-hidden="true" className="absolute top-11 bottom-1 left-5 w-px bg-slate-200 group-last:hidden" />
              <span className={`relative grid size-10 place-items-center rounded-full bg-canvas ${status?.icon ?? "text-teal-800"}`}>
                <CategoryIcon category={event ? iconFor[event.category] : "record"} className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="pt-2 text-slate-600">
                  {entry.date ? formatRecordDate(entry.date) : "Date not found"} · <span className="wrap-anywhere">{entry.name}</span>
                </p>
                <div className="mt-2 flex items-start justify-between gap-3">
                  <h3 className="text-lg font-bold wrap-anywhere text-navy">{event?.title ?? "Record added"}</h3>
                  <button type="button" aria-expanded={open} aria-controls={detailsId} onClick={() => setToggled((current) => {
                    const next = new Set(current);
                    if (!next.delete(key)) next.add(key);
                    return next;
                  })} className="grid size-11 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-canvas">
                    <Chevron open={open} />
                    <span className="sr-only">{open ? "Hide" : "Show"} what this means</span>
                  </button>
                </div>
                {status && <span className={`mt-1 inline-block rounded-full px-3 py-0.5 text-sm font-semibold ${status.badge}`}>{status.label}</span>}
                <p className="mt-2 wrap-anywhere text-slate-800">{event?.text ?? "No changes from earlier records."}</p>
                {open && (
                  <div id={detailsId} className="mt-3 space-y-3 rounded-xl bg-canvas p-4">
                    {event && (
                      <div>
                        <p className="font-bold text-navy">What this means</p>
                        <p className="mt-1 text-slate-800">{event.why}</p>
                      </div>
                    )}
                    {event?.sourceText && (
                      <blockquote className="border-l-2 border-teal-600 pl-3 text-sm wrap-anywhere whitespace-pre-wrap text-slate-700">
                        {event.sourceText.trim()}
                      </blockquote>
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      {entry.dateBasis && <span>Date {entry.dateBasis}{entry.dateSource ? `: “${entry.dateSource}”` : ""}</span>}
                      {onDateChange && firstOfRecord && (
                        <label className="inline-flex items-center gap-2">
                          <span>{entry.date ? "Change date" : "Add the date"}</span>
                          <input type="date" defaultValue={entry.dateBasis === "entered by you" ? entry.date : ""} aria-label={`Date for ${entry.name}`}
                            onChange={(change) => onDateChange(entry.documentId, change.currentTarget.value)}
                            className="min-h-9 rounded-md border border-slate-300 bg-surface px-2 text-sm text-navy" />
                        </label>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
