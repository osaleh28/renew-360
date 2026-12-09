export type MedicationDetails = {
  name: string;
  strength?: string;
  frequency?: string;
  notes?: string;
};

export type Medication = MedicationDetails & { id: string };

export const optionalMedicationFields = [
  { name: "strength", label: "Strength" },
  { name: "frequency", label: "Frequency" },
  { name: "notes", label: "Notes" },
] as const;

export function medicationStorageKey(patientId: string) {
  return "renew360:medications:" + patientId;
}

function isMedication(value: unknown): value is Medication {
  if (typeof value !== "object" || value === null) return false;

  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    item.id.length > 0 &&
    typeof item.name === "string" &&
    item.name.trim().length > 0 &&
    optionalMedicationFields.every(({ name }) => item[name] === undefined || typeof item[name] === "string")
  );
}

export function getMedications(snapshot: string | null, initialNames: readonly string[]): Medication[] {
  if (snapshot !== null) {
    try {
      const parsed: unknown = JSON.parse(snapshot);
      if (Array.isArray(parsed) && parsed.every(isMedication)) return parsed;
    } catch {
      // Unreadable browser data falls back to the demo profile.
    }
  }

  return initialNames.map((name, index) => ({ id: "demo-" + index, name }));
}
