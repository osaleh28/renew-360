import { useMemo, useSyncExternalStore } from "react";
import {
  readHealthInformationSnapshot, saveHealthInformationSnapshot, subscribeToHealthInformationStorage, useDemoResetVersion,
} from "../components/use-health-information-storage.ts";
import { isFindingReviewId, type ComparisonReviewScope } from "../handoff-intelligence/finding-review.ts";
import { findingFollowUpsStorageKey, readFindingFollowUps, type FindingFollowUpStatus } from "./finding-follow-up.ts";

export function saveFindingFollowUp(scope: ComparisonReviewScope, findingId: string, status: FindingFollowUpStatus,
  raw: string | null, resetVersion: string) {
  if (!scope.patientId || !scope.comparisonId || !isFindingReviewId(findingId)) return "unavailable";
  return saveHealthInformationSnapshot(findingFollowUpsStorageKey(scope), {
    version: 1,
    patientId: scope.patientId,
    comparisonId: scope.comparisonId,
    statuses: { ...readFindingFollowUps(raw, scope), [findingId]: status },
  }, raw, resetVersion);
}

export function useFindingFollowUps(scope?: ComparisonReviewScope) {
  const key = scope && findingFollowUpsStorageKey(scope);
  const raw = useSyncExternalStore(subscribeToHealthInformationStorage,
    () => key ? readHealthInformationSnapshot(key) : null, () => null);
  const resetVersion = useDemoResetVersion();
  const followUps = useMemo(() => scope ? readFindingFollowUps(raw, scope) : {}, [raw, scope]);

  function saveFollowUp(findingId: string, status: FindingFollowUpStatus) {
    return scope ? saveFindingFollowUp(scope, findingId, status, raw, resetVersion) : "unavailable";
  }

  return { followUps, saveFollowUp };
}
