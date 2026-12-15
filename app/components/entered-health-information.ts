import type { EnteredHealthInformation } from "../../src/lib/your-list-check.ts";
import { allergiesStorageKey, readAllergyHistory } from "./allergy-storage.ts";
import { listStatusStorageKey, readListStatus } from "./list-status.ts";
import { medicalConditionsStorageKey, readMedicalConditions } from "./medical-condition-storage.ts";
import { getMedications, medicationStorageKey } from "./medication-storage.ts";

/** The browser storage keys behind what the patient entered on Home. */
export function enteredHealthInformationKeys(patientId: string) {
  return [
    medicationStorageKey(patientId), listStatusStorageKey("medications", patientId),
    medicalConditionsStorageKey(patientId), listStatusStorageKey("medical-conditions", patientId),
    allergiesStorageKey(patientId),
  ] as const;
}

/** What the patient entered on Home under Manage My Information, ready to compare with the records. */
export function readEnteredHealthInformation(patientId: string, readSnapshot: (key: string) => string | null): EnteredHealthInformation {
  const [medications, medicationsStatus, conditions, conditionsStatus, allergies] = enteredHealthInformationKeys(patientId).map(readSnapshot);
  const allergyHistory = readAllergyHistory(allergies, []);
  return {
    medications: getMedications(medications, []),
    medicationsStatus: readListStatus(medicationsStatus),
    conditions: readMedicalConditions(conditions, []).filter((condition) => condition.trim()),
    conditionsStatus: readListStatus(conditionsStatus),
    allergies: allergyHistory.entries,
    allergiesStatus: allergyHistory.none ? "none" : allergyHistory.unknown ? "unknown" : undefined,
  };
}
