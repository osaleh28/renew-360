import { sampleRecordName, sampleRecords, sampleRecordText } from "../../src/data/sample-records.ts";
import type { CarePeriod, RecordInput } from "../../src/lib/record-analysis.ts";

// The patient's record library: the extracted text of each document, saved in this browser so every page
// can use it. Original files are not saved. "Clear Saved Data" removes everything under the renew360: prefix.

export type LibraryDocument = RecordInput & {
  source: "upload" | "sample";
  addedAt: number;
};

export type RecordLibrary = { version: 1; patientId: string; documents: LibraryDocument[] };

export const maxLibraryCharacters = 3_000_000;
const periods: readonly CarePeriod[] = ["before", "during", "after"];

export function recordLibraryStorageKey(patientId: string) {
  return "renew360:record-library:" + JSON.stringify(patientId);
}

export function emptyLibrary(patientId: string): RecordLibrary {
  return { version: 1, patientId, documents: [] };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isDocument(value: unknown): value is LibraryDocument {
  return isObject(value) && typeof value.id === "string" && Boolean(value.id) && typeof value.name === "string" && Boolean(value.name) &&
    (value.source === "upload" || value.source === "sample") && typeof value.addedAt === "number" &&
    (value.date === undefined || (typeof value.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.date))) &&
    (value.period === undefined || periods.includes(value.period as CarePeriod)) &&
    Array.isArray(value.sections) && value.sections.every((section) => isObject(section) && typeof section.text === "string" &&
      (section.pageNumber === undefined || (typeof section.pageNumber === "number" && Number.isSafeInteger(section.pageNumber) && section.pageNumber > 0)) &&
      (section.method === undefined || section.method === "Selectable text" || section.method === "OCR"));
}

export function readRecordLibrary(raw: string | null, patientId: string): RecordLibrary {
  if (!raw) return emptyLibrary(patientId);
  try {
    const value: unknown = JSON.parse(raw);
    if (!isObject(value) || value.version !== 1 || value.patientId !== patientId || !Array.isArray(value.documents)) return emptyLibrary(patientId);
    return { version: 1, patientId, documents: value.documents.filter(isDocument) };
  } catch {
    return emptyLibrary(patientId);
  }
}

export function addLibraryDocuments(library: RecordLibrary, documents: readonly LibraryDocument[]): RecordLibrary | undefined {
  const byId = new Map(library.documents.map((document) => [document.id, document]));
  const textOf = (document: RecordInput) => document.sections.map(({ text }) => text).join(" ").replace(/\s+/g, " ").trim().toLowerCase();
  for (const document of documents) {
    // The same document text already saved under another id (for example, a sample record uploaded as a file) is not added twice.
    const text = textOf(document);
    if ([...byId.values()].some((existing) => existing.id !== document.id && textOf(existing) === text)) continue;
    byId.set(document.id, document);
  }
  const next = { ...library, documents: [...byId.values()] };
  return JSON.stringify(next).length > maxLibraryCharacters ? undefined : next;
}

export function removeLibraryDocument(library: RecordLibrary, id: string): RecordLibrary {
  return { ...library, documents: library.documents.filter((document) => document.id !== id) };
}

export function updateLibraryDocument(library: RecordLibrary, id: string, change: Partial<Pick<LibraryDocument, "date" | "period">>): RecordLibrary {
  return {
    ...library,
    documents: library.documents.map((document) => {
      if (document.id !== id) return document;
      const next = { ...document, ...change };
      if (!next.date) delete next.date;
      if (!next.period) delete next.period;
      return next;
    }),
  };
}

/** The fictional sample records, ready to add to the library. */
export function sampleLibraryDocuments(now: number): LibraryDocument[] {
  const assigned: Record<string, CarePeriod> = {
    "sample-2024-01-intake": "during", "sample-2024-03-visit": "during", "sample-2024-08-visit": "during",
    "sample-2025-02-labs": "during", "sample-2025-06-release": "during", "sample-2025-06-clinic": "after",
  };
  return sampleRecords.map((record, index) => ({
    id: record.id, name: sampleRecordName(record), source: "sample", addedAt: now + index, period: assigned[record.id],
    sections: [{ text: sampleRecordText(record), pageNumber: 1, method: "Selectable text" }],
  }));
}

// ---- Discrepancy status ----

// Only two statuses. "Resolved" is reached only by saving who confirmed it or a note, so every
// resolved discrepancy carries a record of how it was confirmed.
export const discrepancyStatusLabels = {
  open: "Open",
  "resolved-confirmed": "Resolved",
} as const;

/** Statuses earlier versions saved; they now count as Open, keeping any note. */
const retiredStatuses = new Set(["awaiting-clarification", "discussed"]);

export type DiscrepancyStatus = keyof typeof discrepancyStatusLabels;
export type DiscrepancyReview = { status: DiscrepancyStatus; note?: string; updatedAt: number };
export type DiscrepancyReviews = Record<string, DiscrepancyReview>;

export const maxDiscrepancyNoteLength = 280;

export function discrepancyStatusStorageKey(patientId: string) {
  return "renew360:discrepancy-status:" + JSON.stringify(patientId);
}

export function isDiscrepancyStatus(value: unknown): value is DiscrepancyStatus {
  return typeof value === "string" && Object.hasOwn(discrepancyStatusLabels, value);
}

export function readDiscrepancyReviews(raw: string | null, patientId: string): DiscrepancyReviews {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    if (value?.version !== 1 || value.patientId !== patientId || !isObject(value.reviews)) return {};
    const reviews: DiscrepancyReviews = {};
    for (const [id, review] of Object.entries(value.reviews as Record<string, unknown>)) {
      if (!/^disc-[0-9a-f]{16}$/.test(id) || !isObject(review) ||
        !(isDiscrepancyStatus(review.status) || retiredStatuses.has(review.status as string)) ||
        typeof review.updatedAt !== "number" || !Number.isSafeInteger(review.updatedAt) || review.updatedAt <= 0) continue;
      const note = typeof review.note === "string" ? review.note.trim().slice(0, maxDiscrepancyNoteLength) : "";
      // Resolved only counts with a note saying who confirmed it.
      const status: DiscrepancyStatus = review.status === "resolved-confirmed" && note ? "resolved-confirmed" : "open";
      reviews[id] = { status, updatedAt: review.updatedAt, ...(note && { note }) };
    }
    return reviews;
  } catch {
    return {};
  }
}

export function getDiscrepancyStatus(reviews: DiscrepancyReviews, id: string): DiscrepancyStatus {
  return reviews[id]?.status ?? "open";
}

export function isResolvedDiscrepancy(status: DiscrepancyStatus) {
  return status === "resolved-confirmed";
}
