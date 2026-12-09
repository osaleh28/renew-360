import type { DocumentTextSection } from "../../app/handoff-intelligence/document-reading";
import type { ComparisonDocument } from "./compare-medical-documents";
import type { ExtractedMedicalItem } from "./extract-medical-information";
import type { UnifiedMedicalEvidence, UnifiedMedicalFinding, UnifiedMedicalInformation } from "./unify-medical-information";

type SourceDocument = Readonly<{ documentId: string; sections: readonly DocumentTextSection[] }>;
type ComparisonCitation = Pick<ExtractedMedicalItem,
  "pageNumber" | "sourceText" | "sourceSentence" | "sectionIndex" | "sourceStart" | "sourceEnd" | "method">;

type UnverifiedComparisonItem = ExtractedMedicalItem & Pick<UnifiedMedicalFinding,
  "humanVerified" | "requiresHumanVerification"> & { extractionMethod: UnifiedMedicalFinding["method"] };
type WithheldReason = "source-needs-review" | "discontinued-medication" | "missing-value" | "source-location-unavailable";
type FindingProvenance = Readonly<{ finding: UnifiedMedicalFinding } & (
  | { comparisonItem: UnverifiedComparisonItem; withheldReason?: never }
  | { comparisonItem?: never; withheldReason: WithheldReason }
)>;

export type UnifiedComparisonRecord = Readonly<{
  comparisonDocument: Omit<ComparisonDocument, "items"> & { items: readonly UnverifiedComparisonItem[] };
  provenance: readonly FindingProvenance[];
  needsReview: UnifiedMedicalInformation["needsReview"];
  medicationDoseConflicts: UnifiedMedicalInformation["medicationDoseConflicts"];
}>;

const qualifiedCondition = /\b(?:likely|unlikely|possible|possibly|probable|probably|potential|suspect(?:ed|s)?|uncertain|unclear|unconfirmed|unknown|questionable|differential|versus|vs|may|might|could|concern for|cannot exclude|rul(?:e|ed)[ -]out|den(?:y|ies|ied)|negative for|no (?:evidence|(?:known )?history) of|not (?:yet )?(?:confirmed|established|diagnosed with|have))\b|\?/i;
const negatedCondition = /^(?:(?:diagnosis|conditions?)\s*:\s*)?(?:no|not|never|without)\b/i;

function isQualifiedCondition(text: string) {
  return qualifiedCondition.test(text) || negatedCondition.test(text.trimStart());
}

function findAiCitation(citation: UnifiedMedicalEvidence, sections: readonly DocumentTextSection[]) {
  let location: ComparisonCitation | undefined;
  for (const [sectionIndex, section] of sections.entries()) {
    if (section.pageNumber !== citation.pageNumber) continue;
    const sourceStart = section.text.indexOf(citation.sourceText);
    if (sourceStart < 0) continue;
    if (location || sourceStart !== section.text.lastIndexOf(citation.sourceText)) return undefined;

    // The legacy method describes how text was read. The finding still carries AI provenance.
    location = {
      pageNumber: citation.pageNumber,
      sourceText: citation.sourceText,
      sectionIndex,
      sourceStart,
      sourceEnd: sourceStart + citation.sourceText.length,
      method: section.method === "OCR" ? "OCR" : "PDF text",
    };
  }
  return location;
}

function isUsableCitation({ pageNumber, sourceText }: UnifiedMedicalEvidence) {
  return sourceText.trim().length > 0 && (pageNumber === undefined || (Number.isSafeInteger(pageNumber) && pageNumber > 0));
}

function asComparisonCitation(evidence: readonly UnifiedMedicalEvidence[], sections?: readonly DocumentTextSection[]) {
  const usable = evidence.filter(isUsableCitation);
  for (const citation of usable) {
    if (citation.method !== "AI-assisted" && Number.isSafeInteger(citation.sectionIndex) && citation.sectionIndex >= 0 &&
        Number.isSafeInteger(citation.sourceStart) && citation.sourceStart >= 0 && Number.isSafeInteger(citation.sourceEnd) &&
        citation.sourceEnd - citation.sourceStart === citation.sourceText.length) {
      const { pageNumber, sourceText, sourceSentence, sectionIndex, sourceStart, sourceEnd, method } = citation;
      const section = sections?.[sectionIndex];
      if (sections && (!section || section.pageNumber !== pageNumber || section.text.slice(sourceStart, sourceEnd) !== sourceText)) {
        continue;
      }
      return { pageNumber, sourceText, sourceSentence, sectionIndex, sourceStart, sourceEnd, method };
    }
  }
  if (!sections) return undefined;
  for (const citation of usable) {
    if (citation.method !== "AI-assisted") continue;
    const located = findAiCitation(citation, sections);
    if (located) return located;
  }
}

function prepareFinding(finding: UnifiedMedicalFinding, sections?: readonly DocumentTextSection[]): FindingProvenance {
  if (finding.reviewReasons.length || (finding.category === "conditions" && (
    isQualifiedCondition(finding.text) || finding.evidence.some((citation) =>
      isQualifiedCondition(citation.sourceText) ||
      (citation.method !== "AI-assisted" && isQualifiedCondition(citation.sourceSentence ?? "")))
  ))) {
    return { finding, withheldReason: "source-needs-review" };
  }
  if (finding.medicationStatus === "discontinued") return { finding, withheldReason: "discontinued-medication" };
  if (!finding.text.trim()) return { finding, withheldReason: "missing-value" };

  const citation = asComparisonCitation(finding.evidence, sections);
  if (!citation) return { finding, withheldReason: "source-location-unavailable" };

  return {
    finding,
    comparisonItem: {
      ...citation,
      category: finding.category,
      text: finding.text,
      documentId: finding.documentId,
      conditionStatus: finding.conditionStatus,
      medicationStatus: finding.medicationStatus,
      allergyStatement: finding.allergyStatement,
      extractionMethod: finding.method,
      humanVerified: false,
      requiresHumanVerification: true,
      reviewReasons: finding.method === "rule-based" ? [] : ["AI-assisted extraction requires human verification."],
    },
  };
}

/**
 * Prepare one document from validated unified findings. Supply its original ordered
 * text sections to resolve offsets for citations that only have AI provenance.
 */
export function adaptUnifiedMedicalComparison(
  document: Readonly<Pick<ComparisonDocument, "id" | "name">>,
  unified: UnifiedMedicalInformation,
  source?: SourceDocument,
): UnifiedComparisonRecord {
  if (!document.id.trim()) throw new Error("A document ID is required for comparison.");

  const owned = ({ documentId }: { documentId: string }) => documentId === document.id;
  const ownedFinding = (finding: UnifiedMedicalFinding) => owned(finding) && finding.evidence.every(owned);
  const sections = source && owned(source) ? source.sections : undefined;
  const provenance = unified.items.filter(ownedFinding).map((finding) => prepareFinding(finding, sections));

  return {
    comparisonDocument: {
      id: document.id,
      name: document.name,
      items: provenance.flatMap(({ comparisonItem }) => comparisonItem ? [comparisonItem] : []),
    },
    provenance,
    needsReview: unified.needsReview.filter(owned),
    medicationDoseConflicts: unified.medicationDoseConflicts.filter((pair) => pair.every(ownedFinding)),
  };
}
