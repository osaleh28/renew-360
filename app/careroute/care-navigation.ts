import { isPlaceId } from "../../src/lib/nearby-healthcare.ts";

// CareRoute navigation: a record of how a patient is trying to reach care.
// It separates what RENEW suggested, what the patient reported, and what an authorized source
// confirmed. In this prototype that last level is simulated and always labeled as such.

export type CareNeed = "clinic" | "pharmacy";
export type ProviderRef =
  | { source: "google"; placeId: string } // Google allows saving place IDs only; names are looked up again.
  | { source: "directory"; directoryId: DirectoryId };

export const navigationLevels = [
  { level: "suggested", label: "Provider suggested", basis: "Suggested by RENEW" },
  { level: "contacted", label: "Contact attempt", basis: "Reported by patient" },
  { level: "scheduled", label: "Appointment scheduled", basis: "Reported by patient" },
  { level: "visited", label: "Visit completed", basis: "Reported by patient" },
  { level: "verified", label: "Connection verified by an authorized source", basis: "Simulated · demo only" },
] as const;
export type NavigationLevel = (typeof navigationLevels)[number]["level"];

export const unsuccessfulReasons = {
  "not-accepting": "Not accepting new patients",
  "no-answer": "No answer or no callback",
  coverage: "Doesn't take my coverage",
  closed: "Closed or no longer at this location",
  distance: "Too far or no way to get there",
  wait: "Next opening is too far away",
  cancelled: "Appointment cancelled or missed",
  other: "Another reason",
} as const;
export type UnsuccessfulReason = keyof typeof unsuccessfulReasons;

export type NavigationEvent =
  | { type: "suggested"; at: number }
  | { type: "contacted"; at: number }
  | { type: "scheduled"; at: number; appointmentDate?: string }
  | { type: "visited"; at: number }
  | { type: "verified"; at: number; simulated: true }
  | { type: "unsuccessful"; at: number; reason: UnsuccessfulReason; level: NavigationLevel };

export type CareAttempt = { id: string; need: CareNeed; provider: ProviderRef; events: NavigationEvent[] };
export type ConcernStatus = "open" | "discussed";
export type CareNavigation = {
  version: 1;
  patientId: string;
  attempts: CareAttempt[];
  concerns: Record<string, ConcernStatus>;
};

export const directoryPathways = {
  "hrsa-health-center": {
    need: "clinic", name: "HRSA Find a Health Center", href: "https://findahealthcenter.hrsa.gov/",
    description: "Community health centers serve patients regardless of ability to pay. Ask about new-patient openings and medication continuity.",
  },
  "medicaid-directory": {
    need: "clinic", name: "Medicaid plan provider directory", href: "https://www.healthcare.gov/medicaid-chip/getting-medicaid-chip/",
    description: "Contact your state Medicaid program or plan for clinics in its network.",
  },
  "211-local-help": {
    need: "clinic", name: "211 Local Assistance", href: "https://211.org/get-help-0",
    description: "Ask your local 211 about clinics, reentry health programs, and transportation to appointments.",
  },
  "drug-cost-help": {
    need: "pharmacy", name: "Help with prescription costs", href: "https://www.medicare.gov/basics/costs/help/drug-costs",
    description: "Learn about programs that help pay for prescriptions, then ask a pharmacy which apply.",
  },
} as const satisfies Record<string, { need: CareNeed; name: string; href: string; description: string }>;
export type DirectoryId = keyof typeof directoryPathways;

export function isDirectoryId(value: unknown): value is DirectoryId {
  return typeof value === "string" && Object.hasOwn(directoryPathways, value);
}

export function navigationStorageKey(patientId: string) {
  return "renew360:careroute-navigation:" + JSON.stringify(patientId);
}

export function emptyNavigation(patientId: string): CareNavigation {
  return { version: 1, patientId, attempts: [], concerns: {} };
}

export function providerKey(provider: ProviderRef) {
  return provider.source === "google" ? `google:${provider.placeId}` : `directory:${provider.directoryId}`;
}

// ---- Reading an attempt ----

export function currentLevel(attempt: CareAttempt): NavigationLevel {
  let level: NavigationLevel = "suggested";
  for (const event of attempt.events) if (event.type !== "unsuccessful") level = event.type;
  return level;
}

export function isUnsuccessful(attempt: CareAttempt) {
  return attempt.events.some(({ type }) => type === "unsuccessful");
}

export function getUnsuccessfulEvent(attempt: CareAttempt) {
  return attempt.events.find((event): event is Extract<NavigationEvent, { type: "unsuccessful" }> => event.type === "unsuccessful");
}

export function getActiveAttempt(navigation: CareNavigation) {
  return navigation.attempts.findLast((attempt) => !isUnsuccessful(attempt));
}

export function hasReportedVisit(navigation: CareNavigation) {
  return navigation.attempts.some((attempt) => !isUnsuccessful(attempt) &&
    attempt.events.some(({ type }) => type === "visited"));
}

const nextLevel: Partial<Record<NavigationLevel, NavigationLevel>> = {
  suggested: "contacted", contacted: "scheduled", scheduled: "visited", visited: "verified",
};

export function getNextLevel(attempt: CareAttempt): NavigationLevel | undefined {
  return isUnsuccessful(attempt) ? undefined : nextLevel[currentLevel(attempt)];
}

// ---- Changing the route (each returns a new value, or undefined if the change is not allowed) ----

export function suggestProvider(navigation: CareNavigation, id: string, need: CareNeed, provider: ProviderRef, now: number) {
  if (!id || navigation.attempts.some((attempt) => attempt.id === id)) return undefined;
  // One active attempt at a time keeps the route readable; earlier attempts stay in the history.
  if (getActiveAttempt(navigation)) return undefined;
  return { ...navigation, attempts: [...navigation.attempts, { id, need, provider, events: [{ type: "suggested" as const, at: now }] }] };
}

function updateAttempt(navigation: CareNavigation, id: string, change: (attempt: CareAttempt) => CareAttempt | undefined) {
  const index = navigation.attempts.findIndex((attempt) => attempt.id === id);
  if (index === -1) return undefined;
  const updated = change(navigation.attempts[index]);
  if (!updated) return undefined;
  const attempts = navigation.attempts.slice();
  attempts[index] = updated;
  return { ...navigation, attempts };
}

/** Patient-reported progress. Verification is never reachable this way. */
export function reportProgress(navigation: CareNavigation, id: string, level: "contacted" | "scheduled" | "visited", now: number,
  appointmentDate?: string) {
  return updateAttempt(navigation, id, (attempt) => {
    if (getNextLevel(attempt) !== level) return undefined;
    const event: NavigationEvent = level === "scheduled"
      ? { type: "scheduled", at: now, ...(appointmentDate && isAppointmentDate(appointmentDate) ? { appointmentDate } : {}) }
      : { type: level, at: now };
    return { ...attempt, events: [...attempt.events, event] };
  });
}

/** A contact attempt that did not work is recorded, kept in the history, and closes this attempt. */
export function reportUnsuccessful(navigation: CareNavigation, id: string, reason: UnsuccessfulReason, now: number) {
  return updateAttempt(navigation, id, (attempt) => {
    const level = currentLevel(attempt);
    if (isUnsuccessful(attempt) || level === "visited" || level === "verified" || !Object.hasOwn(unsuccessfulReasons, reason)) return undefined;
    // Reaching out and being turned away still counts as a reported contact attempt.
    const events: NavigationEvent[] = level === "suggested" ? [...attempt.events, { type: "contacted", at: now }] : [...attempt.events];
    return { ...attempt, events: [...events, { type: "unsuccessful", at: now, reason, level: level === "suggested" ? "contacted" : level }] };
  });
}

/** Demo-only stand-in for a clinic or health plan confirming the visit. Always marked simulated. */
export function simulateVerification(navigation: CareNavigation, id: string, now: number) {
  return updateAttempt(navigation, id, (attempt) => getNextLevel(attempt) === "verified"
    ? { ...attempt, events: [...attempt.events, { type: "verified", at: now, simulated: true }] } : undefined);
}

/** A concern can be marked discussed only after a visit has been reported. */
export function setConcernStatus(navigation: CareNavigation, concernId: string, status: ConcernStatus) {
  if (!concernId || (status === "discussed" && !hasReportedVisit(navigation))) return undefined;
  return { ...navigation, concerns: { ...navigation.concerns, [concernId]: status } };
}

export function getConcernStatus(navigation: CareNavigation, concernId: string): ConcernStatus {
  return navigation.concerns[concernId] ?? "open";
}

// ---- What to try next ----

export type PathwaySuggestion =
  | { kind: "google"; need: CareNeed; placeId: string }
  | { kind: "directory"; need: CareNeed; directoryId: DirectoryId }
  | { kind: "switch-need"; need: CareNeed };

export function getNextPathways(navigation: CareNavigation, {
  need, googlePlaceIds = [], hasOpenMedicationConcerns = false,
}: { need: CareNeed; googlePlaceIds?: readonly string[]; hasOpenMedicationConcerns?: boolean }): PathwaySuggestion[] {
  const tried = new Set(navigation.attempts.map(({ provider }) => providerKey(provider)));
  const suggestions: PathwaySuggestion[] = [];
  for (const placeId of googlePlaceIds) {
    if (!tried.has(`google:${placeId}`)) suggestions.push({ kind: "google", need, placeId });
  }
  for (const [directoryId, { need: directoryNeed }] of Object.entries(directoryPathways)) {
    if (directoryNeed === need && !tried.has(`directory:${directoryId}`)) {
      suggestions.push({ kind: "directory", need, directoryId: directoryId as DirectoryId });
    }
  }
  // A different route to care: if clinics have not worked out and medication is at stake,
  // a pharmacy can check for a prescription on file while the clinic search continues.
  const clinicFailures = navigation.attempts.filter((attempt) => attempt.need === "clinic" && isUnsuccessful(attempt)).length;
  if (need === "clinic" && hasOpenMedicationConcerns && clinicFailures > 0) suggestions.unshift({ kind: "switch-need", need: "pharmacy" });
  return suggestions;
}

// ---- Saved data ----

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isTime(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 8.64e15;
}

export function isAppointmentDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

function readProvider(value: unknown): ProviderRef | undefined {
  if (!isObject(value)) return undefined;
  if (value.source === "google" && isPlaceId(value.placeId)) return { source: "google", placeId: value.placeId };
  if (value.source === "directory" && isDirectoryId(value.directoryId)) return { source: "directory", directoryId: value.directoryId };
}

const levels = new Set<string>(navigationLevels.map(({ level }) => level));

function readEvent(value: unknown): NavigationEvent | undefined {
  if (!isObject(value) || !isTime(value.at)) return undefined;
  const at = value.at;
  switch (value.type) {
    case "suggested": case "contacted": case "visited": return { type: value.type, at };
    case "scheduled": return { type: "scheduled", at, ...(isAppointmentDate(value.appointmentDate) ? { appointmentDate: value.appointmentDate } : {}) };
    case "verified": return value.simulated === true ? { type: "verified", at, simulated: true } : undefined;
    case "unsuccessful":
      return typeof value.reason === "string" && Object.hasOwn(unsuccessfulReasons, value.reason) &&
        typeof value.level === "string" && levels.has(value.level)
        ? { type: "unsuccessful", at, reason: value.reason as UnsuccessfulReason, level: value.level as NavigationLevel } : undefined;
  }
}

function readAttempt(value: unknown): CareAttempt | undefined {
  if (!isObject(value) || typeof value.id !== "string" || !value.id || value.id.length > 100 ||
    (value.need !== "clinic" && value.need !== "pharmacy") || !Array.isArray(value.events) || !value.events.length) return undefined;
  const provider = readProvider(value.provider);
  const events = value.events.map(readEvent);
  if (!provider || events.some((event) => !event) || events[0]?.type !== "suggested") return undefined;
  return { id: value.id, need: value.need, provider, events: events as NavigationEvent[] };
}

export function readNavigation(raw: string | null, patientId: string): CareNavigation {
  if (!raw) return emptyNavigation(patientId);
  try {
    const saved: unknown = JSON.parse(raw);
    if (!isObject(saved) || saved.version !== 1 || saved.patientId !== patientId || !Array.isArray(saved.attempts) ||
      !isObject(saved.concerns)) return emptyNavigation(patientId);
    const attempts = saved.attempts.map(readAttempt);
    if (attempts.some((attempt) => !attempt)) return emptyNavigation(patientId);
    const concerns = Object.fromEntries(Object.entries(saved.concerns).filter((entry): entry is [string, ConcernStatus] =>
      entry[0].length > 0 && (entry[1] === "open" || entry[1] === "discussed")));
    return { version: 1, patientId, attempts: attempts as CareAttempt[], concerns };
  } catch {
    return emptyNavigation(patientId);
  }
}
