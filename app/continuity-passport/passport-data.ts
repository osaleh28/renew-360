import type { Patient } from "../../src/types/patient";
import { listStatusStorageKey, readListStatus } from "../components/list-status.ts";
import { allergiesStorageKey, readAllergyHistory } from "../components/allergy-storage.ts";
import { ageFrom, profileStorageKey, readPatientProfile } from "../components/profile-storage.ts";
import { medicalConditionsStorageKey, readMedicalConditions } from "../components/medical-condition-storage.ts";
import { getMedications, medicationStorageKey } from "../components/medication-storage.ts";
import { medicationIssuesStorageKey, readMedicationIssues } from "../medsafe/medication-issues.ts";

export function readPatientHealthInformation(patient: Patient, readSnapshot: (key: string) => string | null) {
  const { patientId } = patient;
  const profile = readPatientProfile(readSnapshot(profileStorageKey(patientId)));
  const age = ageFrom(profile.dateOfBirth, new Date().toISOString().slice(0, 10));
  return {
    // Everything here is what the person entered on Home under Manage My Information.
    overview: { patientId, name: profile.name || undefined, dateOfBirth: profile.dateOfBirth, age, insurance: profile.insurance },
    conditions: readMedicalConditions(readSnapshot(medicalConditionsStorageKey(patientId)), patient.medicalConditions ?? []).filter((condition) => condition.trim()),
    allergies: readAllergyHistory(readSnapshot(allergiesStorageKey(patientId)), patient.allergies ?? []),
    medications: getMedications(readSnapshot(medicationStorageKey(patientId)), patient.medications ?? []),
    // "None" or "Not sure / Unknown", checked on Home. Allergies keep theirs in their own history.
    conditionsStatus: readListStatus(readSnapshot(listStatusStorageKey("medical-conditions", patientId))),
    medicationsStatus: readListStatus(readSnapshot(listStatusStorageKey("medications", patientId))),
  };
}

export function readContinuityPassport(patient: Patient, readSnapshot: (key: string) => string | null) {
  return {
    ...readPatientHealthInformation(patient, readSnapshot),
    discrepancies: readMedicationIssues(readSnapshot(medicationIssuesStorageKey(patient.patientId)), patient.patientId),
  };
}

export type ContinuityPassportData = ReturnType<typeof readContinuityPassport>;
