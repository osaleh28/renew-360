import type { SavedFinding } from "../handoff-intelligence/comparison-snapshot.ts";

// Turns a documented record difference into why it matters and how time-sensitive it is.
// General planning language only: it never decides which record is correct.

export type UrgencyLevel = "urgent" | "soon" | "routine";
export type FindingUrgency = { level: UrgencyLevel; label: string };


const urgencyRank: Record<UrgencyLevel, number> = { urgent: 0, soon: 1, routine: 2 };

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function normalizeMedicationName(name: string) {
  return name.trim().toLowerCase().split(/[^a-z0-9]+/)[0] ?? "";
}

export function getFindingUrgency(finding: SavedFinding, daysLeft?: number): FindingUrgency {
  if (finding.category === "medications" && daysLeft !== undefined) {
    if (daysLeft <= 0) return { level: "urgent", label: "Medication may have run out" };
    if (daysLeft <= 7) return { level: "urgent", label: `${plural(daysLeft, "day")} of medication left` };
    return { level: "soon", label: `${plural(daysLeft, "day")} of medication left` };
  }
  switch (finding.category) {
    case "medications":
      return finding.type === "present-in-one"
        ? { level: "soon", label: "Ask before your supply runs out" }
        : { level: "soon", label: "Confirm the correct dose" };
    case "allergies":
      return { level: "soon", label: "Confirm before any new prescription" };
    case "follow-up":
      return { level: "soon", label: "Confirm your appointment timing" };
    case "conditions":
      return { level: "routine", label: "Bring up at your next visit" };
  }
}

export function sortByUrgency<T>(items: readonly T[], urgencyOf: (item: T) => FindingUrgency): T[] {
  return items
    .map((item, index) => ({ item, index, rank: urgencyRank[urgencyOf(item).level] }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ item }) => item);
}

export function getWhyItMatters({ category, type }: SavedFinding): string {
  switch (category) {
    case "medications":
      return type === "present-in-one"
        ? "When a medication is missing from one record, the care team using that record may not know you take it. For some medicines, a gap in supply can lead to withdrawal or a return of symptoms."
        : "Records that list different doses can lead to taking too much or too little of a medicine.";
    case "allergies":
      return "If an allergy is missing from a record, a care team could prescribe a medicine that causes a reaction.";
    case "conditions":
      return "A care team that does not know about a health condition may plan care without it.";
    case "follow-up":
      return "Different follow-up instructions can lead to a missed or late appointment.";
  }
}

// Patient-reported days of medication left, entered from CareRoute and keyed by medication name.
export function daysLeftStorageKey(patientId: string) {
  return "renew360:careroute-days-left:" + JSON.stringify(patientId);
}

export const maxDaysLeft = 365;

export function isValidDaysLeft(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= maxDaysLeft;
}

export function readDaysLeft(raw: string | null, patientId: string): Record<string, number> {
  if (!raw) return {};
  try {
    const saved = JSON.parse(raw);
    if (saved?.version !== 1 || saved.patientId !== patientId || !saved.days ||
      typeof saved.days !== "object" || Array.isArray(saved.days)) return {};
    return Object.fromEntries(Object.entries(saved.days).filter((entry): entry is [string, number] =>
      entry[0].length > 0 && isValidDaysLeft(entry[1])));
  } catch {
    return {};
  }
}
