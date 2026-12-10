import type { Patient } from "../../src/types/patient";
import { accessProgressKey, readActionStatus } from "../careroute/healthcare-access-progress.ts";
import { buildHealthcareAccessPlan } from "../careroute/healthcare-access-plan.ts";
import { allergiesStorageKey, readAllergyHistory } from "../components/allergy-storage.ts";
import { healthcareBarrierStorageKey, readBarriers } from "../components/healthcare-barrier-storage.ts";
import { medicalConditionsStorageKey, readMedicalConditions } from "../components/medical-condition-storage.ts";
import { getMedications, medicationStorageKey } from "../components/medication-storage.ts";
import { getMedicationContinuityPlan } from "../medsafe/medication-continuity-plan.ts";
import { medicationIssuesStorageKey, readMedicationIssues } from "../medsafe/medication-issues.ts";
import { medicationVerificationStorageKey, readMedicationVerification } from "../medsafe/medication-verification.ts";

export function readPatientHealthInformation(patient: Patient, readSnapshot: (key: string) => string | null) {
  const { patientId, name, age, insuranceInformation } = patient;
  const barriers = readBarriers(readSnapshot(healthcareBarrierStorageKey(patientId)), patient.healthcareBarriers ?? []);
  return {
    overview: { patientId, name, age, insuranceInformation },
    conditions: readMedicalConditions(readSnapshot(medicalConditionsStorageKey(patientId)), patient.medicalConditions ?? []).filter((condition) => condition.trim()),
    allergies: readAllergyHistory(readSnapshot(allergiesStorageKey(patientId)), patient.allergies ?? []),
    medications: getMedications(readSnapshot(medicationStorageKey(patientId)), patient.medications ?? []).map((medication) => ({
      ...medication,
      completedTasks: readMedicationVerification(readSnapshot(medicationVerificationStorageKey(patientId, medication.id))).length,
    })),
    supplyConcerns: getMedicationContinuityPlan(patient, readSnapshot).filter((action) => action.source === "patient-reported-supply"),
    accessPlan: buildHealthcareAccessPlan(barriers).map(({ barrier, guidance }) => ({
      barrier, guidance,
      status: guidance ? readActionStatus(readSnapshot(accessProgressKey(patientId, barrier.id))) : undefined,
    })),
  };
}

export function readContinuityPassport(patient: Patient, readSnapshot: (key: string) => string | null) {
  return {
    ...readPatientHealthInformation(patient, readSnapshot),
    discrepancies: readMedicationIssues(readSnapshot(medicationIssuesStorageKey(patient.patientId)), patient.patientId),
  };
}

export type ContinuityPassportData = ReturnType<typeof readContinuityPassport>;
