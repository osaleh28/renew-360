import type { AiMedicalExtractionResult } from "./ai-medical-extraction";
import type { ExtractedMedicalItem } from "./extract-medical-information";

type MedicationStatus = NonNullable<ExtractedMedicalItem["medicationStatus"]> | "discontinued";
type FindingValue = Pick<ExtractedMedicalItem, "category" | "text" | "documentId" | "conditionStatus"> & {
  medicationStatus?: MedicationStatus;
};
type RuleItem = Readonly<Omit<ExtractedMedicalItem, "medicationStatus" | "reviewReasons"> & {
  medicationStatus?: MedicationStatus;
  reviewReasons: readonly string[];
}>;
type AiItem = AiMedicalExtractionResult["items"][number];
type ValidatedAiResult = Omit<AiMedicalExtractionResult, "items"> & {
  items: readonly Readonly<Omit<AiItem, "medicationStatus"> & { medicationStatus?: MedicationStatus }>[];
};

type SourceCitation = Pick<ExtractedMedicalItem, "documentId" | "pageNumber" | "sourceText">;
export type UnifiedMedicalEvidence = Readonly<SourceCitation & (
  | { method: "AI-assisted" }
  | Pick<RuleItem, "method" | "sectionIndex" | "sourceStart" | "sourceEnd" | "sourceSentence">
)>;

type AllergyStatement = ExtractedMedicalItem["allergyStatement"];
export type UnifiedMedicalFinding = Readonly<FindingValue & {
  method: "rule-based" | "AI" | "both";
  humanVerified: false;
  requiresHumanVerification: true;
  allergyStatement?: AllergyStatement;
  reviewReasons: readonly string[];
  evidence: readonly UnifiedMedicalEvidence[];
}>;

export type UnifiedMedicalInformation = Readonly<{
  items: readonly UnifiedMedicalFinding[];
  needsReview: AiMedicalExtractionResult["needsReview"];
  medicationDoseConflicts: readonly (readonly [UnifiedMedicalFinding, UnifiedMedicalFinding])[];
}>;

type FindingGroup = {
  value: FindingValue;
  allergyStatement: AllergyStatement;
  reviewReasons: Set<string>;
  evidence: Map<string, UnifiedMedicalEvidence>;
};

const ocrReviewReason = "OCR text needs verification against the original.";

function normalizeWhitespace(text: string) {
  return text.trim().replace(/\s+/g, " ");
}

function allergyStatementFor(text: string): AllergyStatement {
  switch (text.toLowerCase().replace(/\.$/, "")) {
    case "nka":
    case "no known allergies":
      return "no-known-allergies";
    case "nkda":
    case "no known drug allergies":
      return "no-known-drug-allergies";
  }
}

function addFinding(
  groups: Map<string, FindingGroup>,
  value: FindingValue,
  evidence: UnifiedMedicalEvidence,
  reviewReasons: readonly string[] = [],
  declaredAllergyStatement?: AllergyStatement,
) {
  const text = normalizeWhitespace(value.text);
  const wordingAllergyStatement = value.category === "allergies" ? allergyStatementFor(text) : undefined;
  const allergyStatement = declaredAllergyStatement ?? wordingAllergyStatement;
  // Keep medication spelling, units, and instructions intact in the comparison.
  const matchingText = wordingAllergyStatement ?? (value.category === "medications" ? text : text.toLowerCase());
  const qualifiers = [...new Set(reviewReasons.filter((reason) => reason !== ocrReviewReason))].sort();
  const key = JSON.stringify([
    value.documentId, value.category, matchingText, allergyStatement,
    value.conditionStatus, value.medicationStatus, qualifiers,
  ]);

  let group = groups.get(key);
  if (!group) {
    group = { value, allergyStatement, reviewReasons: new Set(), evidence: new Map() };
    groups.set(key, group);
  }
  for (const reason of reviewReasons) group.reviewReasons.add(reason);
  group.evidence.set(JSON.stringify(evidence), evidence);
}

function findMedicationDoseConflicts(items: readonly UnifiedMedicalFinding[]) {
  const groups = new Map<string, { finding: UnifiedMedicalFinding; amount: number }[]>();
  const conflicts: [UnifiedMedicalFinding, UnifiedMedicalFinding][] = [];

  for (const finding of items) {
    if (finding.category !== "medications") continue;
    const dose = /^([^\d]+?) (\d+(?:\.\d+)?) *(mcg|mg|g|mL|ml|units?)(?= |$)(.*)$/.exec(
      normalizeWhitespace(finding.text),
    );
    if (!dose) continue;

    const [, name, amountText, unit, instructions] = dose;
    const amount = Number(amountText);
    // Compare explicit doses with the same unit, instructions, and medication status.
    const key = JSON.stringify([finding.documentId, name.trim().toLowerCase(), unit, instructions, finding.medicationStatus]);
    const comparable = groups.get(key) ?? [];
    for (const previous of comparable) {
      const sameSingleMethod = previous.finding.method === finding.method && finding.method !== "both";
      if (!sameSingleMethod && previous.amount !== amount) conflicts.push([previous.finding, finding]);
    }
    comparable.push({ finding, amount });
    groups.set(key, comparable);
  }
  return conflicts;
}

/**
 * Combine rule-based findings with the output of AI validation. An absent result
 * represents an AI extraction that failed or did not run.
 */
export function unifyMedicalInformation(
  ruleItems: readonly RuleItem[],
  aiResult?: Readonly<ValidatedAiResult> | null,
): UnifiedMedicalInformation {
  const groups = new Map<string, FindingGroup>();

  for (const item of ruleItems) {
    const { category, text, documentId, conditionStatus, medicationStatus } = item;
    const { pageNumber, sourceText, method, sectionIndex, sourceStart, sourceEnd, sourceSentence } = item;
    addFinding(
      groups,
      { category, text, documentId, conditionStatus, medicationStatus },
      { documentId, pageNumber, sourceText, method, sectionIndex, sourceStart, sourceEnd, sourceSentence },
      item.reviewReasons,
      item.allergyStatement,
    );
  }

  for (const item of aiResult?.items ?? []) {
    const { category, text, documentId, conditionStatus, medicationStatus, pageNumber, sourceText, method } = item;
    addFinding(
      groups,
      { category, text, documentId, conditionStatus, medicationStatus },
      { documentId, pageNumber, sourceText, method },
    );
  }

  const items = Array.from(groups.values(), (group): UnifiedMedicalFinding => {
    const evidence = [...group.evidence.values()];
    const hasAi = evidence.some(({ method }) => method === "AI-assisted");
    const hasRule = evidence.some(({ method }) => method !== "AI-assisted");
    return {
      ...group.value,
      allergyStatement: group.allergyStatement,
      reviewReasons: [...group.reviewReasons],
      evidence,
      method: hasAi && hasRule ? "both" : hasAi ? "AI" : "rule-based",
      humanVerified: false,
      requiresHumanVerification: true,
    };
  });

  return {
    items,
    needsReview: aiResult?.needsReview ?? [],
    medicationDoseConflicts: findMedicationDoseConflicts(items),
  };
}
