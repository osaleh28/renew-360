import { useMemo, useSyncExternalStore } from "react";
import type { Patient } from "../../src/types/patient";
import {
  readHealthInformationSnapshot, saveHealthInformationSnapshot, subscribeToHealthInformationStorage, useDemoResetVersion,
} from "../components/use-health-information-storage.ts";
import { findingReviewId } from "../handoff-intelligence/finding-review.ts";
import { useSavedComparison } from "../handoff-intelligence/use-saved-comparison.ts";
import { useMedicationContinuityPlan } from "../medsafe/use-medication-continuity-plan.ts";
import { navigationStorageKey, readNavigation, type CareNavigation } from "./care-navigation.ts";
import { getFindingUrgency, type FindingUrgency } from "./finding-to-fix.ts";
import { resolveDaysLeft, useDaysLeft } from "./use-days-left.ts";

export function useCareNavigation(patientId?: string) {
  const key = patientId ? navigationStorageKey(patientId) : undefined;
  const raw = useSyncExternalStore(subscribeToHealthInformationStorage,
    () => key ? readHealthInformationSnapshot(key) : null, () => null);
  const resetVersion = useDemoResetVersion();
  const navigation = useMemo(() => patientId ? readNavigation(raw, patientId) : undefined, [raw, patientId]);

  /** Applies a change from care-navigation.ts; an undefined result means the change was not allowed. */
  function apply(change: (current: CareNavigation) => CareNavigation | undefined) {
    if (!key || !navigation) return "unavailable";
    const next = change(navigation);
    if (!next) return "not-allowed";
    return saveHealthInformationSnapshot(key, next, raw, resetVersion);
  }

  return { navigation, apply };
}

export type MedicationConcern = {
  id: string;
  medicationName: string;
  detail: string;
  source: "record-difference" | "supply";
  urgency: FindingUrgency;
};

/** Medication concerns that a care route must keep in view until they are reported as discussed. */
export function useMedicationConcerns(patient?: Pick<Patient, "patientId" | "medications">): MedicationConcern[] {
  const comparison = useSavedComparison(patient?.patientId);
  const { medsafe, reported } = useDaysLeft(patient);
  const plan = useMedicationContinuityPlan(patient ?? { patientId: "" });
  return useMemo(() => {
    const concerns: MedicationConcern[] = [];
    for (const finding of comparison?.findings ?? []) {
      if (finding.category !== "medications") continue;
      const days = resolveDaysLeft(finding.medicationName, medsafe, reported)?.days;
      const medicationName = finding.medicationName ?? finding.sources.flatMap(({ values }) => values)[0]?.text ?? "Medication";
      concerns.push({
        id: "finding:" + findingReviewId(comparison!, finding),
        medicationName,
        detail: finding.type === "present-in-one" ? "Listed in only one of your records" : "Your records list different instructions",
        source: "record-difference",
        urgency: getFindingUrgency(finding, days),
      });
    }
    for (const action of plan) {
      if (action.source !== "patient-reported-supply" || !action.medicationName) continue;
      concerns.push({
        id: "supply:" + action.id,
        medicationName: action.medicationName,
        detail: `${action.concern} · about ${action.estimatedFullDays} day${action.estimatedFullDays === 1 ? "" : "s"} left (MedSafe)`,
        source: "supply",
        urgency: { level: "urgent", label: action.concern },
      });
    }
    const rank = { urgent: 0, soon: 1, routine: 2 };
    return concerns.sort((a, b) => rank[a.urgency.level] - rank[b.urgency.level]);
  }, [comparison, medsafe, reported, plan]);
}
