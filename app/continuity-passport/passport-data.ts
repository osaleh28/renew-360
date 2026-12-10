import type { Patient } from "../../src/types/patient";
import { allergiesStorageKey, readAllergyHistory } from "../components/allergy-storage.ts";
import { ageFrom, profileStorageKey, readPatientProfile } from "../components/profile-storage.ts";
import { medicalConditionsStorageKey, readMedicalConditions } from "../components/medical-condition-storage.ts";
import { getMedications, medicationStorageKey } from "../components/medication-storage.ts";
import { getMedicationContinuityPlan } from "../medsafe/medication-continuity-plan.ts";
import { medicationIssuesStorageKey, readMedicationIssues } from "../medsafe/medication-issues.ts";
import { medicationVerificationStorageKey, readMedicationVerification } from "../medsafe/medication-verification.ts";

export function readPatientHealthInformation(patient: Patient, readSnapshot: (key: string) => string | null) {
  const { patientId, insuranceInformation } = patient;
  const profile = readPatientProfile(readSnapshot(profileStorageKey(patientId)));
  const age = ageFrom(profile.dateOfBirth, new Date().toISOString().slice(0, 10));
  return {
    overview: { patientId, name: profile.name || undefined, age, insuranceInformation },
    conditions: readMedicalConditions(readSnapshot(medicalConditionsStorageKey(patientId)), patient.medicalConditions ?? []).filter((condition) => condition.trim()),
    allergies: readAllergyHistory(readSnapshot(allergiesStorageKey(patientId)), patient.allergies ?? []),
    medications: getMedications(readSnapshot(medicationStorageKey(patientId)), patient.medications ?? []).map((medication) => ({
      ...medication,
      completedTasks: readMedicationVerification(readSnapshot(medicationVerificationStorageKey(patientId, medication.id))).length,
    })),
    supplyConcerns: getMedicationContinuityPlan(patient, readSnapshot).filter((action) => action.source === "patient-reported-supply"),
  };
}

export function readContinuityPassport(patient: Patient, readSnapshot: (key: string) => string | null) {
  return {
    ...readPatientHealthInformation(patient, readSnapshot),
    discrepancies: readMedicationIssues(readSnapshot(medicationIssuesStorageKey(patient.patientId)), patient.patientId),
  };
}

export type ContinuityPassportData = ReturnType<typeof readContinuityPassport>;
