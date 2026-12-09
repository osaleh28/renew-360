export const actionStatuses = [
  { value: "not-tried", label: "Not tried" },
  { value: "worked", label: "This worked" },
  { value: "did-not-work", label: "This didn't work" },
] as const;

export type ActionStatus = (typeof actionStatuses)[number]["value"];

export function isActionStatus(value: unknown): value is ActionStatus {
  return actionStatuses.some((status) => status.value === value);
}

export function accessProgressKey(patientId: string, barrierId: string) {
  return "renew360:careroute-progress:" + JSON.stringify([patientId, barrierId]);
}

export function readActionStatus(snapshot: string | null): ActionStatus {
  try {
    const value: unknown = JSON.parse(snapshot ?? "null");
    if (value && typeof value === "object" && "status" in value && isActionStatus(value.status)) return value.status;
  } catch {
    // Unreadable saved progress falls back to the initial status.
  }
  return "not-tried";
}

export function removeAccessProgress(storage: Pick<Storage, "removeItem">, patientId: string, barrierId: string) {
  storage.removeItem(accessProgressKey(patientId, barrierId));
}
