export const barrierTypes = [
  "Transportation",
  "Insurance coverage",
  "Medication access",
  "Appointment availability",
  "Financial difficulties",
  "Documentation or identification",
  "Difficulty understanding medical information",
  "Technology or internet access",
  "Other",
] as const;

type BarrierType = (typeof barrierTypes)[number];
export type BarrierDetails = { type: BarrierType; description?: string; dateIdentified?: string };
export type Barrier = BarrierDetails & { id: string };

export function healthcareBarrierStorageKey(patientId: string) {
  return `renew360:healthcare-barriers:${patientId}`;
}

export function isBarrierType(value: unknown): value is BarrierType {
  return barrierTypes.some((type) => type === value);
}

function isBarrier(value: unknown): value is Barrier {
  if (typeof value !== "object" || value === null) return false;

  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" && entry.id.length > 0 &&
    isBarrierType(entry.type) &&
    (entry.description === undefined || typeof entry.description === "string") &&
    (entry.dateIdentified === undefined || typeof entry.dateIdentified === "string")
  );
}

export function readBarriers(snapshot: string | null, demoBarriers: readonly string[]): Barrier[] {
  if (snapshot !== null) {
    try {
      const parsed: unknown = JSON.parse(snapshot);
      if (Array.isArray(parsed) && parsed.every(isBarrier)) return parsed;
    } catch {
      // Unreadable browser data falls back to the demo profile.
    }
  }

  return demoBarriers.map((barrier, index) => (
    isBarrierType(barrier)
      ? { id: `demo-${index}`, type: barrier }
      : { id: `demo-${index}`, type: "Other", description: barrier }
  ));
}
