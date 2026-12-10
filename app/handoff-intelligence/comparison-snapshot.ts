import type { RuleResult, SafetyCheck } from "../../src/lib/clinical-safety-checks.ts";
import type { ComparisonFinding, MatchedConcept } from "../../src/lib/compare-medical-documents.ts";
import { readMedication } from "../../src/lib/compare-medical-documents.ts";
import type { ExtractedMedicalItem } from "../../src/lib/extract-medical-information";
import type { UnifiedMedicalEvidence } from "../../src/lib/unify-medical-information";
import { readMedicationIssues, type MedicationIssuesSnapshot } from "../medsafe/medication-issues.ts";
import { getComparisonCitations, type DocumentComparisonResult } from "./document-comparison-data.ts";

export const compareRecordsHref = "/handoff-intelligence#document-comparison";
export const careRouteHref = "/careroute#my-next-steps";

type Identity = Pick<MedicationIssuesSnapshot, "patientId" | "comparisonId" | "completedAt">;
type Value = Pick<ExtractedMedicalItem, "text" | "pageNumber" | "medicationStatus" | "conditionStatus">;
export type EvidenceExcerpt = Pick<UnifiedMedicalEvidence, "documentId" | "sourceText" | "pageNumber" | "method">;
type Source = {
  values: Value[];
  citations: EvidenceExcerpt[];
  incomplete: boolean;
};
export type SavedFinding = Pick<ComparisonFinding, "category" | "type" | "description"> & {
  medicationName?: string;
  sources: [Source, Source];
};
export type ComparisonSnapshot = Identity & {
  version: 1;
  documents: MedicationIssuesSnapshot["documents"];
  findings: SavedFinding[];
  /** Safety checks and care-gap rules applied to this comparison. Absent in comparisons saved before they existed. */
  checks?: SafetyCheck[];
  rules?: RuleResult[];
  rulesVersion?: string;
  matchedConcepts?: MatchedConcept[];
};

export function comparisonStorageKey(patientId: string) {
  return "renew360:document-comparison:" + JSON.stringify(patientId);
}

export function comparisonFindingId(comparisonId: string, index: number) {
  return "comparison-evidence-" + encodeURIComponent(comparisonId) + "-" + (index + 1);
}

export function createComparisonSnapshot(result: DocumentComparisonResult, identity: Identity): ComparisonSnapshot {
  const [first, second] = result.documents;
  const { oneSidedObservations, coverage } = result;
  const findings = [...result.findings, ...oneSidedObservations.filter((finding) => {
    const otherSide = finding.document1.items.length ? 1 : 0;
    // An unreadable or unavailable category cannot establish a difference in documentation.
    return !coverage[otherSide].unavailable.includes(finding.category);
  })].map((finding): SavedFinding => {
    const summarize = (record: typeof first, evidence: ComparisonFinding["document1"]): Source => {
      const { citations, incomplete } = getComparisonCitations(record, evidence);
      return {
        values: evidence.items.map(({ text, pageNumber, medicationStatus, conditionStatus }) =>
          ({ text, pageNumber, medicationStatus, conditionStatus })),
        citations: citations.map(({ documentId, sourceText, pageNumber, method }) =>
          ({ documentId, sourceText, pageNumber, method })),
        incomplete,
      };
    };
    const item = finding.document1.items[0] ?? finding.document2.items[0];
    return {
      category: finding.category,
      type: finding.type,
      description: finding.description,
      medicationName: finding.category === "medications" && item ? readMedication(item)?.name : undefined,
      sources: [summarize(first, finding.document1), summarize(second, finding.document2)],
    };
  }).filter(({ type, sources }) => {
    const citedSources = sources.filter(({ citations }) => citations.length).length;
    return citedSources === (type === "present-in-one" ? 1 : 2);
  });
  const { id: firstId, name: firstName } = first.comparisonDocument;
  const { id: secondId, name: secondName } = second.comparisonDocument;
  return {
    version: 1, ...identity, findings,
    documents: [{ id: firstId, name: firstName }, { id: secondId, name: secondName }],
    checks: result.safety.checks, rules: result.safety.rules, rulesVersion: result.safety.version,
    matchedConcepts: result.matchedConcepts,
  };
}

function isCheck(value: unknown, documentIds: readonly string[]): value is SafetyCheck {
  return isObject(value) && ["duplicate-therapy", "result-not-carried-forward", "care-gap"].includes(value.kind as string) &&
    hasText(value.ruleId) && (value.priority === "high" || value.priority === "medium") && hasText(value.title) && hasText(value.detail) &&
    Array.isArray(value.evidence) && value.evidence.every((evidence) => isObject(evidence) &&
      documentIds.includes(evidence.documentId as string) && hasText(evidence.sourceText) && isPage(evidence.pageNumber));
}

function isRule(value: unknown): value is RuleResult {
  return isObject(value) && hasText(value.ruleId) && hasText(value.name) && hasText(value.summary) &&
    ["gap", "found", "not-applicable"].includes(value.status as string);
}

function isMatchedConcept(value: unknown): value is MatchedConcept {
  const isWording = (list: unknown) => Array.isArray(list) && list.length > 0 && list.every(hasText);
  return isObject(value) && (value.category === "conditions" || value.category === "medications") && hasText(value.concept) &&
    Array.isArray(value.wording) && value.wording.length === 2 && isWording(value.wording[0]) && isWording(value.wording[1]);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isPage(value: unknown) {
  return value === undefined || (typeof value === "number" && Number.isSafeInteger(value) && value > 0);
}

function isDocument(value: unknown): value is ComparisonSnapshot["documents"][number] {
  return isObject(value) && hasText(value.id) && hasText(value.name);
}

function isSource(value: unknown, id: string): value is Source {
  return isObject(value) && typeof value.incomplete === "boolean" &&
    Array.isArray(value.values) && value.values.every((item) =>
      isObject(item) && hasText(item.text) && isPage(item.pageNumber) &&
      [undefined, "unchanged", "new", "adjusted", "discontinued"].includes(item.medicationStatus as string | undefined) &&
      (item.conditionStatus === undefined || hasText(item.conditionStatus))) &&
    Array.isArray(value.citations) && Boolean(value.citations.length) === Boolean(value.values.length) &&
    value.citations.every((citation) => isObject(citation) && citation.documentId === id &&
      hasText(citation.sourceText) && isPage(citation.pageNumber) &&
      (citation.method === "PDF text" || citation.method === "OCR" || citation.method === "AI-assisted"));
}

function isFinding(value: unknown, documents: ComparisonSnapshot["documents"]): value is SavedFinding {
  if (!isObject(value) || !hasText(value.description) ||
      (value.medicationName !== undefined && !hasText(value.medicationName)) ||
      !Array.isArray(value.sources) || value.sources.length !== 2 ||
      !isSource(value.sources[0], documents[0].id) || !isSource(value.sources[1], documents[1].id)) return false;
  const citedSources = value.sources.filter(({ citations }) => citations.length).length;
  switch (value.type) {
    case "present-in-one":
      return citedSources === 1 && (value.category === "medications" || value.category === "conditions" || value.category === "follow-up");
    case "different-value":
      return citedSources === 2 && (value.category === "medications" || value.category === "allergies" || value.category === "follow-up");
    case "direct-conflict":
      return citedSources === 2 && value.category === "allergies";
    default:
      return false;
  }
}

export function readComparisonSnapshot(raw: string | null, patientId: string): ComparisonSnapshot | undefined {
  if (!raw) return undefined;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isObject(value) || value.version !== 1 || value.patientId !== patientId || !hasText(value.comparisonId) ||
        typeof value.completedAt !== "number" || !Number.isSafeInteger(value.completedAt) || value.completedAt <= 0 ||
        !Array.isArray(value.documents) || value.documents.length !== 2 ||
        !isDocument(value.documents[0]) || !isDocument(value.documents[1]) ||
        value.documents[0].id === value.documents[1].id || !Array.isArray(value.findings)) return undefined;
    const documents: ComparisonSnapshot["documents"] = [value.documents[0], value.documents[1]];
    const documentIds = documents.map(({ id }) => id);
    return {
      version: 1, patientId, documents, comparisonId: value.comparisonId, completedAt: value.completedAt,
      findings: value.findings.filter((finding) => isFinding(finding, documents)),
      ...(Array.isArray(value.checks) && { checks: value.checks.filter((check) => isCheck(check, documentIds)) }),
      ...(Array.isArray(value.rules) && { rules: value.rules.filter(isRule) }),
      ...(hasText(value.rulesVersion) && { rulesVersion: value.rulesVersion }),
      ...(Array.isArray(value.matchedConcepts) && { matchedConcepts: value.matchedConcepts.filter(isMatchedConcept) }),
    };
  } catch {
    return undefined;
  }
}

function fromMedicationIssues({ issues, ...snapshot }: MedicationIssuesSnapshot): ComparisonSnapshot {
  const findings = new Map<string, SavedFinding>();
  for (const issue of issues) {
    const key = JSON.stringify(issue.sources.map(({ values }) => [...new Set(values.map(({ text, medicationStatus }) =>
      JSON.stringify([text.trim().replace(/\s+/g, " "), medicationStatus])))].sort()));
    const sources = issue.sources.map(({ documentId, values, citations, needsSourceReview }): Source => ({
      values, incomplete: needsSourceReview,
      citations: citations.map((citation) => ({ documentId, ...citation })),
    }));
    const existing = findings.get(key);
    if (existing) {
      for (const [index, source] of sources.entries()) {
        existing.sources[index].citations.push(...source.citations);
        existing.sources[index].values.push(...source.values);
        existing.sources[index].incomplete ||= source.incomplete;
      }
      existing.medicationName ||= issue.medicationName;
    } else {
      findings.set(key, {
        category: "medications", type: "different-value", medicationName: issue.medicationName,
        description: "The records document different instructions for this medication.",
        sources: [sources[0], sources[1]],
      });
    }
  }
  return { ...snapshot, findings: [...findings.values()] };
}

export function readSavedComparison(patientId: string, comparisonRaw: string | null, medicationIssuesRaw: string | null) {
  const saved = readComparisonSnapshot(comparisonRaw, patientId);
  const medicationIssues = readMedicationIssues(medicationIssuesRaw, patientId);
  if (medicationIssues && (!saved || medicationIssues.completedAt > saved.completedAt)) return fromMedicationIssues(medicationIssues);
  return saved;
}
