import type { Patient } from "../../src/types/patient";
import { getMedications, medicationStorageKey } from "../components/medication-storage.ts";
import { medicationIssuesStorageKey, readMedicationIssues, type MedicationIssuesSnapshot } from "./medication-issues.ts";
import { getMedicationSupplyStatus } from "./medication-supply-status.ts";
import { calculateMedicationSupply, medicationSupplyStorageKey, readSupplyInputs } from "./medication-supply.ts";

type RecordSource = {
  documentId: string;
  documentName: string;
  pageNumbers: number[];
  hasUnknownPage: boolean;
  needsSourceReview: boolean;
};

export type MedicationContinuityAction = {
  id: string;
  medicationName?: string;
  concern: string;
  nextStep: string;
} & (
  | { source: "patient-reported-supply"; estimatedFullDays: number }
  | { source: "medical-record-discrepancy"; recordSources: RecordSource[] }
);

function discrepancyKey(issue: MedicationIssuesSnapshot["issues"][number]) {
  // Repeated citations for the same documented difference should produce one action.
  const sources = issue.sources.map(({ documentId, values }) => {
    const documentedValues = values.map(({ text, medicationStatus }) =>
      JSON.stringify([text.trim().replace(/\s+/g, " "), medicationStatus]));
    return [documentId, [...new Set(documentedValues)].sort()];
  });
  return JSON.stringify(sources);
}

export function getMedicationContinuityPlan(
  { patientId, medications = [] }: Pick<Patient, "patientId" | "medications">,
  readSnapshot: (key: string) => string | null,
): MedicationContinuityAction[] {
  const entries = getMedications(readSnapshot(medicationStorageKey(patientId)), medications);
  const supplyActions = new Map<string, MedicationContinuityAction>();
  for (const { id, name } of entries) {
    if (supplyActions.has(id)) continue;
    const inputs = readSupplyInputs(readSnapshot(medicationSupplyStorageKey(patientId, id)));
    const { fullDays } = calculateMedicationSupply(inputs);
    if (fullDays === undefined) continue;
    const status = getMedicationSupplyStatus(fullDays);
    if (status.kind !== "low" && status.kind !== "possibly-exhausted") continue;

    supplyActions.set(id, {
      id: JSON.stringify(["supply", id]),
      medicationName: name,
      concern: status.label,
      nextStep: status.message,
      source: "patient-reported-supply",
      estimatedFullDays: Number(fullDays),
    });
  }

  const snapshot = readMedicationIssues(readSnapshot(medicationIssuesStorageKey(patientId)), patientId);
  if (!snapshot) return [...supplyActions.values()];

  const recordActions = new Map<string, MedicationContinuityAction>();
  for (const issue of snapshot.issues) {
    const key = discrepancyKey(issue);
    const existing = recordActions.get(key);
    if (existing && (existing.medicationName || !issue.medicationName)) continue;

    recordActions.set(key, {
      id: JSON.stringify(["records", key]),
      medicationName: issue.medicationName,
      concern: "Medication information differs",
      nextStep: "Your medical records contain different medication information. Ask a pharmacist or healthcare professional to review the documented instructions.",
      source: "medical-record-discrepancy",
      recordSources: issue.sources.map((source, index) => {
        const pages = source.citations.map(({ pageNumber }) => pageNumber);
        return {
          documentId: source.documentId,
          documentName: snapshot.documents[index].name,
          pageNumbers: [...new Set(pages.filter((page) => page !== undefined))].sort((a, b) => a - b),
          hasUnknownPage: pages.includes(undefined),
          needsSourceReview: source.needsSourceReview,
        };
      }),
    });
  }

  return [...supplyActions.values(), ...recordActions.values()];
}
