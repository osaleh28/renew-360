import { useMemo, useSyncExternalStore } from "react";
import {
  readHealthInformationSnapshot, saveHealthInformationSnapshot, subscribeToHealthInformationStorage, useDemoResetVersion,
} from "../components/use-health-information-storage.ts";
import {
  findingReviewsStorageKey, readFindingReviews, type ComparisonReviewScope, type FindingReviewStatus,
} from "./finding-review.ts";

export function saveFindingReview(scope: ComparisonReviewScope, findingId: string, status: FindingReviewStatus,
  raw: string | null, resetVersion: string) {
  if (!scope.patientId || !scope.comparisonId) return "unavailable";
  return saveHealthInformationSnapshot(findingReviewsStorageKey(scope), {
    version: 1,
    patientId: scope.patientId,
    comparisonId: scope.comparisonId,
    statuses: { ...readFindingReviews(raw, scope), [findingId]: status },
  }, raw, resetVersion);
}

export function useFindingReviews(scope?: ComparisonReviewScope) {
  const key = scope && findingReviewsStorageKey(scope);
  const raw = useSyncExternalStore(subscribeToHealthInformationStorage,
    () => key ? readHealthInformationSnapshot(key) : null, () => null);
  const resetVersion = useDemoResetVersion();
  const reviews = useMemo(() => scope ? readFindingReviews(raw, scope) : {}, [raw, scope]);

  function saveReview(findingId: string, status: FindingReviewStatus) {
    return scope ? saveFindingReview(scope, findingId, status, raw, resetVersion) : "unavailable";
  }

  return { reviews, saveReview };
}
