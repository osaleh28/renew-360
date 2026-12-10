// The patient's own name and date of birth, entered by them and saved only in this browser.
// RENEW ships with no built-in patient identity, so nothing personal appears until the patient adds it.

export type PatientProfile = { name: string; dateOfBirth?: string };

export const maxProfileNameLength = 80;

export function profileStorageKey(patientId: string) {
  return `renew360:profile:${patientId}`;
}

export function readPatientProfile(snapshot: string | null): PatientProfile {
  if (!snapshot) return { name: "" };
  try {
    const value: unknown = JSON.parse(snapshot);
    if (!value || typeof value !== "object") return { name: "" };
    const { name, dateOfBirth } = value as Record<string, unknown>;
    return {
      name: typeof name === "string" ? name.trim().slice(0, maxProfileNameLength) : "",
      ...(typeof dateOfBirth === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) && { dateOfBirth }),
    };
  } catch {
    return { name: "" };
  }
}

/** Whole years between a YYYY-MM-DD birth date and today's YYYY-MM-DD date. */
export function ageFrom(dateOfBirth: string | undefined, today: string) {
  if (!dateOfBirth || !today || dateOfBirth > today) return undefined;
  const [by, bm, bd] = dateOfBirth.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}
