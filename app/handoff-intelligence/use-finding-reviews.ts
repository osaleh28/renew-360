import { useMemo, useSyncExternalStore } from "react";
import {
  readHealthInformationSnapshot, saveHealthInformationSnapshot, subscribeToHealthInformationStorage, useDemoResetVersion,
} from "../components/use-health-information-storage.ts";
import {
  findingReviewsStorageKey, maxReviewNoteLength, readFindingReviewDetails, readFindingReviews,
  type ComparisonReviewScope, type FindingReviewStatus,
} from "./finding-review.ts";

export function saveFindingReview(scope: ComparisonReviewScope, findingId: string, status: FindingReviewStatus,
  raw: string | null, resetVersion: string, note?: string, now = Date.now()) {
  if (!scope.patientId || !scope.comparisonId) return "unavailable";
  const details = readFindingReviewDetails(raw, scope);
  const previousNote = details[findingId]?.note;
  const nextNote = (note ?? previousNote ?? "").trim().slice(0, maxReviewNoteLength);
  return saveHealthInformationSnapshot(findingReviewsStorageKey(scope), {
    version: 1,
    patientId: scope.patientId,
    comparisonId: scope.comparisonId,
    statuses: { ...readFindingReviews(raw, scope), [findingId]: status },
    details: { ...details, [findingId]: { updatedAt: now, ...(nextNote && { note: nextNote }) } },
  }, raw, resetVersion);
}

export function useFindingReviews(scope?: ComparisonReviewScope) {
  const key = scope && findingReviewsStorageKey(scope);
  const raw = useSyncExternalStore(subscribeToHealthInformationStorage,
    () => key ? readHealthInformationSnapshot(key) : null, () => null);
  const resetVersion = useDemoResetVersion();
  const reviews = useMemo(() => scope ? readFindingReviews(raw, scope) : {}, [raw, scope]);
  const details = useMemo(() => scope ? readFindingReviewDetails(raw, scope) : {}, [raw, scope]);

  function saveReview(findingId: string, status: FindingReviewStatus, note?: string) {
    return scope ? saveFindingReview(scope, findingId, status, raw, resetVersion, note) : "unavailable";
  }

  return { reviews, details, saveReview };
}
