import { useMemo, useSyncExternalStore } from "react";
import { analyzeRecords } from "../../src/lib/record-analysis.ts";
import { withYourList } from "../../src/lib/your-list-check.ts";
import { enteredHealthInformationKeys, readEnteredHealthInformation } from "../components/entered-health-information.ts";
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

/** What the patient entered on Home, as one string that only changes when an entry does. */
function useEnteredSnapshot(patientId?: string) {
  return useSyncExternalStore(subscribeToHealthInformationStorage,
    () => patientId ? JSON.stringify(enteredHealthInformationKeys(patientId).map(readHealthInformationSnapshot)) : null, () => null);
}

/** The records analysis alone, without the comparison with what the patient entered. */
export function useRecordsOnlyAnalysis(patientId?: string) {
  const { library } = useRecordLibrary(patientId);
  return useMemo(() => library?.documents.length ? analyzeRecords(library.documents) : undefined, [library]);
}

/**
 * The shared analysis of the patient's records that every page uses. Its discrepancies include
 * "Your list vs. your records": what the patient entered on Home compared with the records.
 */
export function useRecordAnalysis(patientId?: string) {
  const analysis = useRecordsOnlyAnalysis(patientId);
  const entered = useEnteredSnapshot(patientId);
  return useMemo(() => {
    if (!analysis || !patientId || entered === null) return analysis;
    const [snapshots, keys] = [JSON.parse(entered) as (string | null)[], enteredHealthInformationKeys(patientId)];
    return withYourList(analysis, readEnteredHealthInformation(patientId, (key) => snapshots[keys.indexOf(key as never)] ?? null));
  }, [analysis, entered, patientId]);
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
