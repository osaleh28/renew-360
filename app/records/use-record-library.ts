import { useMemo, useSyncExternalStore } from "react";
import { analyzeRecords } from "../../src/lib/record-analysis.ts";
import {
  readHealthInformationSnapshot, saveHealthInformationSnapshot, subscribeToHealthInformationStorage, useDemoResetVersion,
} from "../components/use-health-information-storage.ts";
import {
  discrepancyStatusStorageKey, maxDiscrepancyNoteLength, readDiscrepancyReviews, readRecordLibrary, recordLibraryStorageKey,
  type DiscrepancyStatus, type RecordLibrary,
} from "./record-library.ts";

function useStoredValue(key: string | undefined) {
  return useSyncExternalStore(subscribeToHealthInformationStorage, () => key ? readHealthInformationSnapshot(key) : null, () => null);
}

/** The patient's saved record library and a way to change it. */
export function useRecordLibrary(patientId?: string) {
  const key = patientId ? recordLibraryStorageKey(patientId) : undefined;
  const raw = useStoredValue(key);
  const resetVersion = useDemoResetVersion();
  const library = useMemo(() => patientId ? readRecordLibrary(raw, patientId) : undefined, [raw, patientId]);

  /** Applies a change; an undefined result means the library would be too large to save. */
  function update(change: (current: RecordLibrary) => RecordLibrary | undefined) {
    if (!key || !library) return "unavailable" as const;
    const next = change(library);
    if (!next) return "too-large" as const;
    return saveHealthInformationSnapshot(key, next, raw, resetVersion);
  }

  return { library, update };
}

/** The shared analysis of the patient's records that every page uses. */
export function useRecordAnalysis(patientId?: string) {
  const { library } = useRecordLibrary(patientId);
  return useMemo(() => library?.documents.length ? analyzeRecords(library.documents) : undefined, [library]);
}

export function useDiscrepancyReviews(patientId?: string) {
  const key = patientId ? discrepancyStatusStorageKey(patientId) : undefined;
  const raw = useStoredValue(key);
  const resetVersion = useDemoResetVersion();
  const reviews = useMemo(() => patientId ? readDiscrepancyReviews(raw, patientId) : {}, [raw, patientId]);

  function saveReview(id: string, status: DiscrepancyStatus, note?: string, now = Date.now()) {
    if (!key || !patientId) return "unavailable" as const;
    const nextNote = (note ?? reviews[id]?.note ?? "").trim().slice(0, maxDiscrepancyNoteLength);
    // A discrepancy is only resolved once the patient records who confirmed it.
    if (status === "resolved-confirmed" && !nextNote) return "needs-note" as const;
    return saveHealthInformationSnapshot(key, {
      version: 1, patientId,
      reviews: { ...reviews, [id]: { status, updatedAt: now, ...(nextNote && { note: nextNote }) } },
    }, raw, resetVersion);
  }

  return { reviews, saveReview };
}
