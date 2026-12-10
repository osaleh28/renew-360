import { useSyncExternalStore } from "react";
import type { Patient } from "../../src/types/patient";
import { readHealthInformationSnapshot, subscribeToHealthInformationStorage } from "../components/use-health-information-storage.ts";
import { getMedicationContinuityPlan, type MedicationContinuityAction } from "./medication-continuity-plan.ts";

export function useMedicationContinuityPlan(patient: Pick<Patient, "patientId" | "medications">) {
  const snapshot = useSyncExternalStore(
    subscribeToHealthInformationStorage,
    // React requires the same snapshot when the saved actions are unchanged.
    () => JSON.stringify(getMedicationContinuityPlan(patient, readHealthInformationSnapshot)),
    () => "[]",
  );
  return JSON.parse(snapshot) as MedicationContinuityAction[];
}
