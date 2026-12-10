"use client";

import Link from "next/link";
import { useId, useState } from "react";
import type { SavedFinding } from "../handoff-intelligence/comparison-snapshot.ts";
import { getWhyItMatters, maxDaysLeft, type FindingUrgency } from "./finding-to-fix.ts";
import type { DaysLeftSource } from "./use-days-left.ts";

const urgencyStyles: Record<FindingUrgency["level"], string> = {
  urgent: "border-rose-300 bg-rose-50 text-rose-900",
  soon: "border-amber-300 bg-amber-50 text-amber-900",
  routine: "border-slate-300 bg-surface text-slate-800",
};
const urgencyNames: Record<FindingUrgency["level"], string> = { urgent: "Urgent", soon: "Act soon", routine: "When you can" };

const secondaryButton = "min-h-11 rounded-lg border border-slate-300 bg-surface px-3 py-2 text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-60";

export function UrgencyBadge({ urgency }: { urgency: FindingUrgency }) {
  return (
    <p className={`inline-flex flex-wrap items-center gap-x-1 rounded-full border px-3 py-1 text-xs font-bold ${urgencyStyles[urgency.level]}`}>
      <span>{urgencyNames[urgency.level]}</span><span aria-hidden="true">·</span><span>{urgency.label}</span>
    </p>
  );
}

export function WhyItMatters({ finding }: { finding: SavedFinding }) {
  return (
    <>
      <h4 className="mt-3 font-semibold text-navy">Why this matters</h4>
      <p>{getWhyItMatters(finding)}</p>
    </>
  );
}

export function DaysLeftControl({ medicationName, daysLeft, onSave }: {
  medicationName: string;
  daysLeft?: DaysLeftSource;
  onSave?: (medicationName: string, days: number | undefined) => string;
}) {
  const inputId = useId();
  const [value, setValue] = useState("");
  const [feedback, setFeedback] = useState("");

  if (daysLeft?.from === "medsafe") {
    return (
      <p className="mt-3">
        <span className="font-semibold text-navy">Supply from MedSafe:</span> about {daysLeft.days} day{daysLeft.days === 1 ? "" : "s"} left.{" "}
        <Link href="/medsafe" className="font-semibold text-teal-800 underline">Update in MedSafe</Link>
      </p>
    );
  }

  return (
    <form className="mt-3" onSubmit={(event) => {
      event.preventDefault();
      const trimmed = value.trim();
      const days = trimmed === "" ? undefined : Number(trimmed);
      if (days !== undefined && (!/^\d+$/.test(trimmed) || days > maxDaysLeft)) {
        setFeedback(`Enter a whole number from 0 to ${maxDaysLeft}.`);
        return;
      }
      const result = onSave?.(medicationName, days) ?? "unavailable";
      setFeedback(result === "saved" ? (days === undefined ? "Cleared." : "Saved in this browser.")
        : result === "changed" ? "Saved information changed. Try again." : "Could not save in this browser.");
      if (result === "saved") setValue("");
    }}>
      <label htmlFor={inputId} className="block font-semibold text-navy">
        About how many days of {medicationName} do you have left?
      </label>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input id={inputId} type="text" inputMode="numeric" autoComplete="off" maxLength={3} value={value}
          placeholder={daysLeft ? String(daysLeft.days) : "e.g. 4"} onChange={(event) => setValue(event.currentTarget.value)}
          className="min-h-11 w-24 rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base text-navy" />
        <button type="submit" className={secondaryButton}>{daysLeft && value.trim() === "" ? "Clear" : "Save"}</button>
      </div>
      <p role="status" className="mt-1 text-slate-700">{feedback}</p>
    </form>
  );
}
