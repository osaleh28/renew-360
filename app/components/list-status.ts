// "None" or "Not sure / Unknown" for a Home list, so an empty list can say why it is empty.

export type ListStatus = "none" | "unknown";
export type ListStatusKind = "medical-conditions" | "medications";

export function listStatusStorageKey(kind: ListStatusKind, patientId: string) {
  return `renew360:${kind}-status:${patientId}`;
}

export function readListStatus(snapshot: string | null): ListStatus | undefined {
  if (snapshot === null) return undefined;
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (typeof parsed === "object" && parsed !== null && "status" in parsed && (parsed.status === "none" || parsed.status === "unknown")) return parsed.status;
  } catch {
    // Unreadable browser data counts as no choice.
  }
  return undefined;
}

/** What an empty list shows, by the box that was checked. */
export function listStatusText(status: ListStatus | undefined, noneText: string) {
  return status === "none" ? noneText : status === "unknown" ? "Not sure / Unknown" : undefined;
}
