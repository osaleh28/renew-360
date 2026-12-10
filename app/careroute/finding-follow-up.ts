import type { ComparisonSnapshot } from "../handoff-intelligence/comparison-snapshot.ts";
import { findingReviewId, isFindingReviewId, type ComparisonReviewScope } from "../handoff-intelligence/finding-review.ts";

export const findingFollowUpLabels = {
  "not-followed-up": "I haven't followed up yet",
  contacted: "I contacted someone",
  waiting: "I'm waiting for a response",
  "answer-received": "I received an answer",
} as const;

export type FindingFollowUpStatus = keyof typeof findingFollowUpLabels;
export type FindingFollowUps = Partial<Record<string, FindingFollowUpStatus>>;

export function findingFollowUpsStorageKey({ patientId, comparisonId }: ComparisonReviewScope) {
  return "renew360:comparison-follow-ups:" + JSON.stringify([patientId, comparisonId]);
}

export function isFindingFollowUpStatus(value: unknown): value is FindingFollowUpStatus {
  return typeof value === "string" && Object.hasOwn(findingFollowUpLabels, value);
}

export function readFindingFollowUps(raw: string | null, scope: ComparisonReviewScope): FindingFollowUps {
  if (!raw) return {};
  try {
    const saved = JSON.parse(raw);
    if (saved?.version !== 1 || saved.patientId !== scope.patientId || saved.comparisonId !== scope.comparisonId ||
      !saved.statuses || typeof saved.statuses !== "object" || Array.isArray(saved.statuses)) return {};
    return Object.fromEntries(Object.entries(saved.statuses).filter((entry): entry is [string, FindingFollowUpStatus] =>
      isFindingReviewId(entry[0]) && isFindingFollowUpStatus(entry[1])));
  } catch {
    return {};
  }
}

export function getFindingFollowUpStatus(followUps: FindingFollowUps, findingId: string): FindingFollowUpStatus {
  return followUps[findingId] ?? "not-followed-up";
}

export function countFindingFollowUps(comparison: ComparisonSnapshot, followUps: FindingFollowUps) {
  const counts: Record<FindingFollowUpStatus, number> = {
    "not-followed-up": 0,
    contacted: 0,
    waiting: 0,
    "answer-received": 0,
  };
  for (const finding of comparison.findings) {
    counts[getFindingFollowUpStatus(followUps, findingReviewId(comparison, finding))]++;
  }
  return counts;
}
