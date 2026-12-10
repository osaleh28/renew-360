export const barrierTypes = [
  "Transportation",
  "Insurance coverage",
  "Medication access",
  "Appointment availability",
  "Financial difficulties",
  "Documentation or identification",
  "Primary care access",
  "Difficulty understanding medical information",
  "Technology or internet access",
  "Other",
] as const;

type BarrierType = (typeof barrierTypes)[number];
type BarrierSituation = { id: string; label: string };

const uncertainSituation = { id: "not-sure", label: "I’m not sure yet" };
const otherSituation = { id: "something-else", label: "My situation is different" };
const situationsByType: Partial<Record<BarrierType, readonly BarrierSituation[]>> = {
  "Insurance coverage": [
    { id: "uninsured", label: "I do not have health insurance" }, uncertainSituation, otherSituation,
  ],
  "Documentation or identification": [
    { id: "no-government-id", label: "I do not have a government-issued ID" }, uncertainSituation, otherSituation,
  ],
  Transportation: [
    { id: "transportation-difficulty", label: "I have trouble getting to healthcare appointments" }, uncertainSituation, otherSituation,
  ],
  "Primary care access": [
    { id: "no-primary-care-provider", label: "I do not have a primary care provider" }, uncertainSituation, otherSituation,
  ],
  "Medication access": [
    { id: "medication-access-difficulty", label: "I have trouble getting my prescribed medications" }, uncertainSituation, otherSituation,
  ],
};

export type BarrierDetails = { type: BarrierType; situation?: string | null; description?: string; dateIdentified?: string };
export type Barrier = BarrierDetails & { id: string };

export function getBarrierSituations(type: BarrierType | "") {
  return type ? situationsByType[type] ?? [] : [];
}

export function getBarrierSituation(type: BarrierType, situation: unknown) {
  return getBarrierSituations(type).find(({ id }) => id === situation);
}

export function isSameBarrier(left: BarrierDetails, right: BarrierDetails) {
  const normalize = (text?: string) => (text ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return left.type === right.type && left.situation === right.situation && normalize(left.description) === normalize(right.description);
}

export function healthcareBarrierStorageKey(patientId: string) {
  return `renew360:healthcare-barriers:${patientId}`;
}

export function isBarrierType(value: unknown): value is BarrierType {
  return barrierTypes.some((type) => type === value);
}

function isBarrier(value: unknown): value is Omit<Barrier, "situation"> & { situation?: unknown } {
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
      if (Array.isArray(parsed) && parsed.every(isBarrier)) {
        return parsed.map(({ situation, ...barrier }) => situation === undefined ? barrier : {
          ...barrier, situation: typeof situation === "string" ? situation : null,
        });
      }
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
