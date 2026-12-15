export const severities = ["Mild", "Moderate", "Severe", "Unknown"] as const;
type Severity = (typeof severities)[number];
export type AllergyDetails = { allergen: string; reaction?: string; severity?: Severity };
export type Allergy = AllergyDetails & { id: string };
/** unknown: "Not sure / Unknown" is checked. none: "None" is checked (no known allergies). */
export type AllergyHistory = { unknown: boolean; none?: boolean; entries: Allergy[] };

export function allergiesStorageKey(patientId: string) {
  return `renew360:allergies:${patientId}`;
}

export function isSeverity(value: unknown): value is Severity {
  return severities.some((severity) => severity === value);
}

function isAllergy(value: unknown): value is Allergy {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" && entry.id.length > 0 &&
    typeof entry.allergen === "string" && entry.allergen.trim().length > 0 &&
    (entry.reaction === undefined || typeof entry.reaction === "string") &&
    (entry.severity === undefined || isSeverity(entry.severity))
  );
}

export function readAllergyHistory(snapshot: string | null, initialAllergies: readonly string[]): AllergyHistory {
  if (snapshot !== null) {
    try {
      const parsed: unknown = JSON.parse(snapshot);
      if (typeof parsed === "object" && parsed !== null && "unknown" in parsed && "entries" in parsed) {
        const { unknown, entries } = parsed;
        const none = "none" in parsed && parsed.none === true;
        if (typeof unknown === "boolean" && Array.isArray(entries) && entries.every(isAllergy)) return { unknown, ...(none ? { none } : {}), entries };
      }
    } catch {
      // Unreadable browser data falls back to the demo profile.
    }
  }

  return {
    unknown: false,
    entries: initialAllergies.map((allergen, index) => ({ id: `demo-${index}`, allergen })),
  };
}
