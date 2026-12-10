import { adaptUnifiedMedicalComparison, type UnifiedComparisonRecord } from "../../src/lib/adapt-unified-medical-comparison.ts";
import { runSafetyChecks } from "../../src/lib/clinical-safety-checks.ts";
import { compareMedicalDocuments, type ComparisonFinding } from "../../src/lib/compare-medical-documents.ts";
import type { UnifiedMedicalEvidence } from "../../src/lib/unify-medical-information";
import type { DocumentTextSection } from "./document-reading";
import { getUnifiedDocumentData, type SummaryDocument } from "./unified-summary-data.ts";

export type DocumentComparisonSource = SummaryDocument & {
  name: string;
  sections?: readonly DocumentTextSection[];
};

export function compareUnifiedDocuments(documents: readonly DocumentComparisonSource[], firstId: string, secondId: string) {
  if (firstId === secondId) return undefined;
  const first = documents.find(({ id }) => id === firstId);
  const second = documents.find(({ id }) => id === secondId);
  if (!first?.items || !second?.items) return undefined;

  const prepare = (document: DocumentComparisonSource) => {
    const { result, aiStatus } = getUnifiedDocumentData(document);
    const source = document.sections && { documentId: document.id, sections: document.sections };
    return { ...adaptUnifiedMedicalComparison(document, result, source), aiStatus };
  };
  const left = prepare(first);
  const right = prepare(second);
  const result = compareMedicalDocuments(left.comparisonDocument, right.comparisonDocument);
  // A one-sided observation does not establish a discrepancy. Require eligible evidence on both sides.
  const findings = result.findings.filter(({ document1, document2 }) => document1.items.length && document2.items.length);
  const oneSidedObservations = result.findings.filter(({ type, document1, document2 }) =>
    type === "present-in-one" && Boolean(document1.items.length) !== Boolean(document2.items.length));
  const safety = runSafetyChecks(
    { ...left.comparisonDocument, sections: first.sections },
    { ...right.comparisonDocument, sections: second.sections },
  );
  return {
    documents: [left, right] as const, findings, oneSidedObservations, coverage: result.coverage,
    matchedConcepts: result.matchedConcepts, safety,
  };
}

export type DocumentComparisonResult = NonNullable<ReturnType<typeof compareUnifiedDocuments>>;

export function getComparisonCitations(record: UnifiedComparisonRecord, evidence: ComparisonFinding["document1"]) {
  if (record.comparisonDocument.id !== evidence.documentId) return { citations: [], incomplete: true };

  const citations = new Map<string, UnifiedMedicalEvidence>();
  let incomplete = !evidence.items.length;
  for (const item of evidence.items) {
    const provenance = record.provenance.find(({ comparisonItem }) => comparisonItem === item);
    if (!provenance?.finding.evidence.length) incomplete = true;
    for (const citation of provenance?.finding.evidence ?? []) {
      if (citation.documentId === evidence.documentId && citation.sourceText.trim()) {
        citations.set(JSON.stringify(citation), citation);
      } else {
        incomplete = true;
      }
    }
  }
  return { citations: [...citations.values()], incomplete };
}
