import type { SafetyCheck } from "../../src/lib/clinical-safety-checks.ts";
import type { ComparisonSnapshot, SavedFinding } from "./comparison-snapshot.ts";

// Every status is patient-reported. "Confirmed" statuses record what the patient says a clinician or pharmacist told them.
export const findingReviewLabels = {
  "not-reviewed": "Not reviewed yet",
  "reviewed-documents": "I reviewed the documents",
  "needs-help": "I need help reviewing this",
  "confirmed-first": "Care team confirmed the first record",
  "confirmed-second": "Care team confirmed the second record",
  "intentional-change": "Care team confirmed an intentional change",
  "still-applies": "Care team confirmed this still applies",
  "no-longer-applies": "Care team confirmed this no longer applies",
  discussed: "I discussed this with my care team",
} as const;

export type FindingReviewStatus = keyof typeof findingReviewLabels;
export type FindingReviews = Record<string, FindingReviewStatus>;
export type FindingReviewDetail = { note?: string; updatedAt: number };
export type FindingReviewDetails = Record<string, FindingReviewDetail>;

export const resolvedReviewStatuses: ReadonlySet<FindingReviewStatus> = new Set([
  "confirmed-first", "confirmed-second", "intentional-change", "still-applies", "no-longer-applies", "discussed",
]);

export function isResolvedReview(status: FindingReviewStatus) {
  return resolvedReviewStatuses.has(status);
}

/** The resolution choices that fit a finding: which record is right, or whether a one-sided entry still applies. */
export function reviewChoicesFor(finding: Pick<SavedFinding, "type"> | "check"): FindingReviewStatus[] {
  const base: FindingReviewStatus[] = ["not-reviewed", "reviewed-documents", "needs-help"];
  if (finding === "check") return [...base, "discussed"];
  return finding.type === "present-in-one"
    ? [...base, "still-applies", "no-longer-applies"]
    : [...base, "confirmed-first", "confirmed-second", "intentional-change"];
}

export const maxReviewNoteLength = 280;
export type ComparisonReviewScope = Pick<ComparisonSnapshot, "patientId" | "comparisonId">;

const findingIdPattern = /^finding-[0-9a-f]{16}$/;
const hashOffset = BigInt("14695981039346656037");
const hashPrime = BigInt("1099511628211");

export function isFindingReviewId(value: string) {
  return findingIdPattern.test(value);
}

function sortedUnique(entries: readonly string[]) {
  return [...new Set(entries)].sort();
}

export function findingReviewId(comparison: Pick<ComparisonSnapshot, "documents">, finding: SavedFinding) {
  // Identify the documented difference independently of the presentation order.
  const sources = finding.sources.map(({ values, citations }, index) => JSON.stringify([
    comparison.documents[index].id,
    sortedUnique(values.map(({ text, pageNumber, medicationStatus, conditionStatus }) =>
      JSON.stringify([text, pageNumber, medicationStatus, conditionStatus]))),
    sortedUnique(citations.map(({ sourceText, pageNumber, method }) => JSON.stringify([sourceText, pageNumber, method]))),
  ]));
  return hashReviewId(JSON.stringify([finding.category, finding.type, sources.sort()]));
}

function hashReviewId(identity: string) {
  let hash = hashOffset;
  for (let index = 0; index < identity.length; index++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(identity.charCodeAt(index))) * hashPrime);
  }
  return "finding-" + hash.toString(16).padStart(16, "0");
}

/** A review id for a safety check, stored with finding reviews so both share one review record. */
export function checkReviewId(check: Pick<SafetyCheck, "kind" | "ruleId" | "evidence">) {
  const evidence = sortedUnique(check.evidence.map(({ documentId, sourceText, pageNumber }) => JSON.stringify([documentId, sourceText, pageNumber])));
  return hashReviewId(JSON.stringify(["check", check.kind, check.ruleId, evidence]));
}

export function findingReviewsStorageKey({ patientId, comparisonId }: ComparisonReviewScope) {
  return "renew360:comparison-reviews:" + JSON.stringify([patientId, comparisonId]);
}

export function isFindingReviewStatus(value: unknown): value is FindingReviewStatus {
  return typeof value === "string" && Object.hasOwn(findingReviewLabels, value);
}

export function readFindingReviews(raw: string | null, scope: ComparisonReviewScope): FindingReviews {
  if (!raw) return {};
  try {
    const saved = JSON.parse(raw);
    if (saved?.version !== 1 || saved.patientId !== scope.patientId || saved.comparisonId !== scope.comparisonId ||
      !saved.statuses || typeof saved.statuses !== "object" || Array.isArray(saved.statuses)) return {};
    const entries = Object.entries(saved.statuses).filter((entry): entry is [string, FindingReviewStatus] =>
      isFindingReviewId(entry[0]) && isFindingReviewStatus(entry[1]));
    return Object.fromEntries(entries);
  } catch {
    return {};
  }
}

export function readFindingReviewDetails(raw: string | null, scope: ComparisonReviewScope): FindingReviewDetails {
  if (!raw) return {};
  try {
    const saved = JSON.parse(raw);
    if (saved?.version !== 1 || saved.patientId !== scope.patientId || saved.comparisonId !== scope.comparisonId ||
      !saved.details || typeof saved.details !== "object" || Array.isArray(saved.details)) return {};
    const details: FindingReviewDetails = {};
    for (const [id, value] of Object.entries(saved.details as Record<string, unknown>)) {
      if (!isFindingReviewId(id) || !value || typeof value !== "object") continue;
      const { note, updatedAt } = value as Record<string, unknown>;
      if (typeof updatedAt !== "number" || !Number.isSafeInteger(updatedAt) || updatedAt <= 0) continue;
      details[id] = { updatedAt, ...(typeof note === "string" && note.trim() && { note: note.trim().slice(0, maxReviewNoteLength) }) };
    }
    return details;
  } catch {
    return {};
  }
}

export function getFindingReviewStatus(reviews: FindingReviews, findingId: string): FindingReviewStatus {
  return reviews[findingId] ?? "not-reviewed";
}
