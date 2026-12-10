export function medicalConditionsStorageKey(patientId: string) {
  return `renew360:medical-conditions:${patientId}`;
}

export function readMedicalConditions(snapshot: string | null, initialConditions: string[]) {
  if (snapshot !== null) {
    try {
      const parsed: unknown = JSON.parse(snapshot);
      if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string")) return parsed;
    } catch {
      // Unreadable browser data falls back to the demo profile.
    }
  }
  return initialConditions;
}
