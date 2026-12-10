import { useMemo, useSyncExternalStore } from "react";
import { readHealthInformationSnapshot, subscribeToHealthInformationStorage } from "../components/use-health-information-storage.ts";
import { medicationIssuesStorageKey } from "../medsafe/medication-issues.ts";
import { comparisonStorageKey, readSavedComparison } from "./comparison-snapshot.ts";

export function useSavedComparison(patientId?: string) {
  const comparison = useSyncExternalStore(subscribeToHealthInformationStorage,
    () => patientId ? readHealthInformationSnapshot(comparisonStorageKey(patientId)) : null, () => null);
  const medicationIssues = useSyncExternalStore(subscribeToHealthInformationStorage,
    () => patientId ? readHealthInformationSnapshot(medicationIssuesStorageKey(patientId)) : null, () => null);
  return useMemo(() => patientId ? readSavedComparison(patientId, comparison, medicationIssues) : undefined,
    [patientId, comparison, medicationIssues]);
}
