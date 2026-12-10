import type { ComparisonSnapshot, SavedFinding } from "./comparison-snapshot.ts";

export const findingReviewLabels = {
  "not-reviewed": "Not reviewed yet",
  "reviewed-documents": "I reviewed the documents",
  "needs-help": "I need help reviewing this",
} as const;

export type FindingReviewStatus = keyof typeof findingReviewLabels;
export type FindingReviews = Record<string, FindingReviewStatus>;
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
  const identity = JSON.stringify([finding.category, finding.type, sources.sort()]);
  let hash = hashOffset;
  for (let index = 0; index < identity.length; index++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(identity.charCodeAt(index))) * hashPrime);
  }
  return "finding-" + hash.toString(16).padStart(16, "0");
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

export function getFindingReviewStatus(reviews: FindingReviews, findingId: string): FindingReviewStatus {
  return reviews[findingId] ?? "not-reviewed";
}
