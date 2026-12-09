export const medicationVerificationTasks = [
  { id: "name-strength", label: "Confirm medication name and strength" },
  { id: "dose-frequency", label: "Confirm prescribed dose and frequency" },
  { id: "continuation", label: "Confirm whether medication should be continued" },
  { id: "contact", label: "Identify a pharmacy or healthcare professional to contact" },
] as const;

export type MedicationVerificationTask = (typeof medicationVerificationTasks)[number]["id"];

export function medicationVerificationStorageKey(patientId: string, medicationId: string) {
  return "renew360:medsafe-verification:" + JSON.stringify([patientId, medicationId]);
}

export function readMedicationVerification(snapshot: string | null): MedicationVerificationTask[] {
  if (!snapshot) return [];

  try {
    const value: unknown = JSON.parse(snapshot);
    if (!value || typeof value !== "object" || !("completed" in value) || !Array.isArray(value.completed)) return [];
    const completed = value.completed;
    return medicationVerificationTasks.filter(({ id }) => completed.includes(id)).map(({ id }) => id);
  } catch {
    return [];
  }
}

export function updateMedicationVerification(snapshot: string | null, task: MedicationVerificationTask, checked: boolean) {
  const completed = readMedicationVerification(snapshot);
  return {
    completed: medicationVerificationTasks.filter(({ id }) => id === task ? checked : completed.includes(id)).map(({ id }) => id),
  };
}

export function removeMedicationVerification(storage: Pick<Storage, "removeItem">, patientId: string, medicationId: string) {
  storage.removeItem(medicationVerificationStorageKey(patientId, medicationId));
}
