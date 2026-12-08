import {
  medicalInformationCategories,
  type ExtractedMedicalItem,
} from "./extract-medical-information.ts";
import type { DocumentTextSection } from "../../app/handoff-intelligence/document-reading";
import { matchesNarrativeDemo, narrativeDemo } from "../data/narrative-demo.ts";
import { interpretNarrativeDemoValue, type NarrativeValueReviewReason } from "./narrative-value-validation.ts";

type Category = ExtractedMedicalItem["category"];

export type MedicalExtractionDocument = Readonly<{
  documentId: string;
  sections: readonly Readonly<Pick<DocumentTextSection, "text" | "pageNumber">>[];
}>;

export type AiExtractedMedicalItem = Readonly<
  Pick<ExtractedMedicalItem, "category" | "text" | "sourceText" | "documentId" | "pageNumber"> & {
    method: "AI-assisted";
    humanVerified: false;
    requiresHumanVerification: true;
  }
>;

export type AiMedicalItemForReview = Readonly<Omit<AiExtractedMedicalItem, "text"> & {
  proposedValue: string;
  reason: NarrativeValueReviewReason;
}>;

export type AiMedicalExtractionResult = {
  items: readonly AiExtractedMedicalItem[];
  needsReview: readonly AiMedicalItemForReview[];
};

export interface AiMedicalExtractionService {
  /** Return source-supported values and separate interpretations that need review. */
  extract(document: MedicalExtractionDocument, signal?: AbortSignal): Promise<AiMedicalExtractionResult>;
}

type ValidationFailure =
  | "invalid-fields"
  | "invalid-category"
  | "document-mismatch"
  | "invalid-page"
  | "quotation-not-found"
  | "ambiguous-quotation"
  | "unsupported-finding";

export type AiMedicalItemValidation =
  | { valid: true; item: AiExtractedMedicalItem }
  | { valid: false; review: AiMedicalItemForReview }
  | { valid: false; reason: ValidationFailure };

const categories = new Set<string>(medicalInformationCategories.map(({ id }) => id));
const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

// An initial allowlist of explicit assertions. Keep the entire value after the cue,
// including any stated dosage, reaction, or follow-up timing.
const assertionCues: Record<Category, RegExp> = {
  conditions: /^(?:the )?patient (?:has a diagnosis of|was diagnosed with) /i,
  medications: /^(?:the )?patient (?:takes|was prescribed) /i,
  allergies: /^(?:the )?patient (?:is allergic to|has an allergy to) /i,
  "follow-up": /^(?:(?:the )?patient (?:should|must) )?(?:follow up|return) /i,
};

const qualifiedWording = /\b(?:no|not|never|negative for|without|den(?:y|ies|ied)|possible|possibly|probable|probably|potential|suspect(?:ed|s)?|unlikely|uncertain|unconfirmed|unknown|questionable|may|might|could|rul(?:e|ed)[ -]out|in error|cannot exclude|concern for|history of|versus|vs)\b|\?/i;

function supportsFinding(category: Category, value: string, quotation: string) {
  const assertion = quotation.replace(/[.!]$/, "");
  if (category === "allergies" && /^(?:(?:the )?patient has )?no known (?:drug )?allergies$/i.test(assertion)) {
    return value === assertion.replace(/^(?:the )?patient has /i, "");
  }

  const cue = assertion.match(assertionCues[category]);
  if (!cue || qualifiedWording.test(assertion)) return false;

  // Retain the action and any wording about whether it is required or recommended.
  const documentedValue = category === "follow-up"
    ? assertion.replace(/^(?:the )?patient /i, "")
    : assertion.slice(cue[0].length);
  return value === documentedValue;
}

function isNonblankString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isCategory(value: unknown): value is Category {
  return typeof value === "string" && categories.has(value);
}

function originalOffset(text: string, offset: number): number {
  let removed = 0;
  for (const whitespace of text.matchAll(/\s+/g)) {
    if (whitespace.index - removed >= offset) break;
    removed += whitespace[0].length - 1;
  }
  return offset + removed;
}

function resolveQuotation(sections: MedicalExtractionDocument["sections"], quotation: string) {
  const normalizedQuotation = quotation.trim().replace(/\s+/g, " ");
  let match: { sectionText: string; start: number } | undefined;

  for (const { text } of sections) {
    const normalizedText = text.replace(/\s+/g, " ");
    const start = normalizedText.indexOf(normalizedQuotation);
    if (start === -1) continue;
    if (match || normalizedText.indexOf(normalizedQuotation, start + 1) !== -1) {
      return "ambiguous-quotation";
    }
    match = { sectionText: text, start };
  }

  if (!match) return "quotation-not-found";
  const { sectionText, start } = match;
  // Map both offsets back to the original text so the returned quote retains every source character.
  const sourceStart = originalOffset(sectionText, start);
  const sourceEnd = originalOffset(sectionText, start + normalizedQuotation.length);
  return { sectionText, sourceText: sectionText.slice(sourceStart, sourceEnd) };
}

function quotesWholeSentence(sectionText: string, quotation: string): boolean {
  // A matching substring can omit the qualifier at the start or end of a sentence.
  for (const { segment } of sentences.segment(sectionText)) {
    if (segment.trim() === quotation) return true;
  }
  return false;
}

function validateSourceEvidence(
  document: MedicalExtractionDocument, documentId: string, pageNumber: unknown, quotation: string,
) {
  if (documentId !== document.documentId) return "document-mismatch";
  if (pageNumber !== undefined &&
      (typeof pageNumber !== "number" || !Number.isSafeInteger(pageNumber) || pageNumber < 1)) {
    return "invalid-page";
  }
  const citedSections = document.sections.filter((section) => section.pageNumber === pageNumber);
  if (citedSections.length === 0) return "invalid-page";

  const match = resolveQuotation(citedSections, quotation);
  return typeof match === "string" ? match : { ...match, pageNumber };
}

/** Checks source evidence before interpreting the proposed value. */
export function validateAiMedicalItem(
  candidate: unknown,
  document: MedicalExtractionDocument,
): AiMedicalItemValidation {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    return { valid: false, reason: "invalid-fields" };
  }

  const { category, text, sourceText: quotation, documentId, pageNumber, method, humanVerified, requiresHumanVerification } =
    candidate as Partial<Record<keyof AiExtractedMedicalItem, unknown>>;
  if (!isNonblankString(text) || !isNonblankString(quotation) || !isNonblankString(documentId) ||
      method !== "AI-assisted" || humanVerified !== false ||
      (requiresHumanVerification !== undefined && requiresHumanVerification !== true)) {
    return { valid: false, reason: "invalid-fields" };
  }
  if (!isCategory(category)) return { valid: false, reason: "invalid-category" };
  const match = validateSourceEvidence(document, documentId, pageNumber, quotation);
  if (typeof match === "string") return { valid: false, reason: match };
  const { sectionText, sourceText } = match;
  const evidence = { category, sourceText, documentId, pageNumber: match.pageNumber, method, humanVerified, requiresHumanVerification: true } as const;

  if (documentId === narrativeDemo.documentId && matchesNarrativeDemo(document.sections)) {
    const result = interpretNarrativeDemoValue(category, text, sourceText);
    if (result.status === "accepted") return { valid: true, item: { ...evidence, text: result.value } };
    if (result.status === "review") return { valid: false, review: { ...evidence, proposedValue: text, reason: result.reason } };
  } else if (quotesWholeSentence(sectionText, sourceText) && supportsFinding(category, text, sourceText)) {
    return { valid: true, item: { ...evidence, text } };
  }

  return { valid: false, reason: "unsupported-finding" };
}
