import { readMedication } from "../../src/lib/compare-medical-documents.ts";
import type { ExtractedMedicalItem } from "../../src/lib/extract-medical-information";
import type { UnifiedMedicalEvidence } from "../../src/lib/unify-medical-information";
import { getComparisonCitations, type DocumentComparisonResult } from "../handoff-intelligence/document-comparison-data.ts";

type SavedDocument = { id: string; name: string };
type SavedValue = Pick<ExtractedMedicalItem, "text" | "pageNumber" | "medicationStatus">;
type SavedCitation = Pick<UnifiedMedicalEvidence, "sourceText" | "pageNumber" | "method">;
type IssueSource = {
  documentId: string;
  values: SavedValue[];
  citations: SavedCitation[];
  needsSourceReview: boolean;
};
type SavedIssue = {
  category: "medications";
  medicationName?: string;
  sources: [IssueSource, IssueSource];
  requiresHumanVerification: true;
};

export type MedicationIssuesSnapshot = {
  version: 1;
  patientId: string;
  comparisonId: string;
  completedAt: number;
  documents: [SavedDocument, SavedDocument];
  issues: SavedIssue[];
};

export function medicationIssuesStorageKey(patientId: string) {
  return "renew360:medsafe-medication-issues:" + JSON.stringify(patientId);
}

export function createMedicationIssuesSnapshot(
  comparison: DocumentComparisonResult,
  identity: Pick<MedicationIssuesSnapshot, "patientId" | "comparisonId" | "completedAt">,
): MedicationIssuesSnapshot {
  const [left, right] = comparison.documents;
  const summarizeDocument = ({ id, name }: SavedDocument) => ({ id, name });
  const documents: MedicationIssuesSnapshot["documents"] =
    [summarizeDocument(left.comparisonDocument), summarizeDocument(right.comparisonDocument)];
  const issues: SavedIssue[] = [];

  for (const finding of comparison.findings) {
    if (finding.category !== "medications" || finding.type !== "different-value") continue;
    if ([finding.document1, finding.document2].some(({ documentId, items }) =>
      items.some((item) => item.category !== "medications" || item.documentId !== documentId))) continue;
    const first = getComparisonCitations(left, finding.document1);
    const second = getComparisonCitations(right, finding.document2);
    if (first.incomplete || second.incomplete || !first.citations.length || !second.citations.length) continue;

    const summarizeSource = (evidence: typeof finding.document1, citations: readonly UnifiedMedicalEvidence[]): IssueSource => ({
      documentId: evidence.documentId,
      values: evidence.items.map(({ text, pageNumber, medicationStatus }) => ({ text, pageNumber, medicationStatus })),
      citations: citations.map(({ sourceText, pageNumber, method }) => ({ sourceText, pageNumber, method })),
      needsSourceReview: comparison.coverage.some(({ documentId, uncertain }) =>
        documentId === evidence.documentId && uncertain.includes("medications")),
    });
    const names = [...finding.document1.items, ...finding.document2.items].map((item) => readMedication(item)?.name);
    const medicationName = names.every((name) => name === names[0]) ? names[0] : undefined;

    issues.push({
      category: "medications",
      medicationName,
      sources: [summarizeSource(finding.document1, first.citations), summarizeSource(finding.document2, second.citations)],
      requiresHumanVerification: true,
    });
  }
  return { version: 1, ...identity, documents, issues };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nonblank(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function validPage(value: unknown): value is number | undefined {
  return value === undefined || (typeof value === "number" && Number.isSafeInteger(value) && value > 0);
}

function isSavedDocument(value: unknown): value is SavedDocument {
  return isRecord(value) && nonblank(value.id) && nonblank(value.name);
}

function isSavedValue(value: unknown): value is SavedValue {
  return isRecord(value) && nonblank(value.text) && validPage(value.pageNumber) &&
    (value.medicationStatus === undefined || value.medicationStatus === "unchanged" ||
      value.medicationStatus === "new" || value.medicationStatus === "adjusted");
}

function isSavedCitation(value: unknown): value is SavedCitation {
  return isRecord(value) && nonblank(value.sourceText) && validPage(value.pageNumber) &&
    (value.method === "AI-assisted" || value.method === "PDF text" || value.method === "OCR");
}

function isIssueSource(value: unknown, documentId: string): value is IssueSource {
  return isRecord(value) && value.documentId === documentId && typeof value.needsSourceReview === "boolean" &&
    Array.isArray(value.values) && value.values.length > 0 && value.values.every(isSavedValue) &&
    Array.isArray(value.citations) && value.citations.length > 0 && value.citations.every(isSavedCitation);
}

function isSavedIssue(value: unknown, first: SavedDocument, second: SavedDocument): value is SavedIssue {
  return isRecord(value) && value.category === "medications" && value.requiresHumanVerification === true &&
    (value.medicationName === undefined || nonblank(value.medicationName)) &&
    Array.isArray(value.sources) && value.sources.length === 2 &&
    isIssueSource(value.sources[0], first.id) && isIssueSource(value.sources[1], second.id);
}

export function readMedicationIssues(snapshot: string | null, patientId: string): MedicationIssuesSnapshot | undefined {
  if (!snapshot) return undefined;
  try {
    const value: unknown = JSON.parse(snapshot);
    if (!isRecord(value) || value.version !== 1 || value.patientId !== patientId || !nonblank(value.comparisonId) ||
        typeof value.completedAt !== "number" || !Number.isSafeInteger(value.completedAt) || value.completedAt <= 0 ||
        value.completedAt > 8.64e15 || !Array.isArray(value.documents) || value.documents.length !== 2 ||
        !isSavedDocument(value.documents[0]) || !isSavedDocument(value.documents[1]) ||
        value.documents[0].id === value.documents[1].id || !Array.isArray(value.issues)) return undefined;

    const [first, second] = value.documents;
    if (!value.issues.every((issue) => isSavedIssue(issue, first, second))) return undefined;
    return {
      version: 1, patientId, comparisonId: value.comparisonId, completedAt: value.completedAt,
      documents: [first, second], issues: value.issues,
    };
  } catch {
    return undefined;
  }
}

export function saveMedicationIssues(storage: Pick<Storage, "getItem" | "setItem">, snapshot: MedicationIssuesSnapshot) {
  const key = medicationIssuesStorageKey(snapshot.patientId);
  const saved = readMedicationIssues(storage.getItem(key), snapshot.patientId);
  if (saved && saved.completedAt > snapshot.completedAt) return;
  storage.setItem(key, JSON.stringify(snapshot));
}

export function discardMedicationIssuesForDocument(
  storage: Pick<Storage, "getItem" | "removeItem">, patientId: string, documentId: string,
) {
  const key = medicationIssuesStorageKey(patientId);
  const saved = readMedicationIssues(storage.getItem(key), patientId);
  if (saved?.documents.some(({ id }) => id === documentId)) storage.removeItem(key);
}
