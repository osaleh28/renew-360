import {
  extractMedicalInformation,
  medicalInformationCategories,
  type ExtractedMedicalItem,
} from "./extract-medical-information.ts";
import type { DocumentTextSection } from "../../app/handoff-intelligence/document-reading";
import { matchesNarrativeDemo } from "../data/narrative-demo.ts";
import { interpretNarrativeDemoValue, type NarrativeValueReviewReason } from "./narrative-value-validation.ts";

type Category = ExtractedMedicalItem["category"];

export type MedicalExtractionDocument = Readonly<{
  documentId: string;
  sections: readonly Readonly<Pick<DocumentTextSection, "text" | "pageNumber">>[];
}>;

export type AiExtractedMedicalItem = Readonly<
  Pick<ExtractedMedicalItem, "category" | "text" | "sourceText" | "documentId" | "pageNumber" | "conditionStatus" | "medicationStatus"> & {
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

function normalizedValue(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.!]$/, "");
}

function containsDocumentedValue(source: string, proposal: string): boolean {
  // Use complete, contiguous words so a value cannot borrow a dose or timing from another entry.
  const value = normalizedValue(proposal);
  return Boolean(value) && normalizedValue(source).split(/\s*[;,:]\s*/).some((part) =>
    ` ${normalizedValue(part)} `.includes(` ${value} `),
  );
}

function matchesAllergyStatement(item: ExtractedMedicalItem, text: string): boolean {
  const value = normalizedValue(text);
  if (item.allergyStatement === "no-known-drug-allergies") return value === "nkda" || value === "no known drug allergies";
  if (item.allergyStatement === "no-known-allergies") return value === "nka" || value === "no known allergies";
  return false;
}

const medicationStatus = /\b(?:histor(?:y|ical)|prior|previous(?:ly)?|past|former(?:ly)?|used to|had taken|was taking|no longer|stopped|discontinu(?:e|ed)|d\s*\/\s*c|off|hold|held|withheld|completed|omit|avoid|refused|consider(?:ed)?|planned|pending)\b/i;
const entryContinuation = /^(?:and|or|then|once|twice|every|daily|weekly|at|in|as needed|prn|by mouth|dose|strength|frequency|mg|mcg|ml|units?|inhaler|tablets?|capsules?)\b/i;

function matchesIndependentListEntry(item: ExtractedMedicalItem, text: string): boolean {
  if ((item.category !== "conditions" && item.category !== "medications") ||
      /[:\r\n]/.test(item.text) || qualifiedWording.test(item.text) ||
      (item.category === "medications" && medicationStatus.test(item.text))) return false;

  // Treat a semicolon as a separator only when each clause can stand on its own.
  const entries = item.text.split(";").map(normalizedValue);
  return entries.length > 1 && entries.every((entry) => /^[a-z]/.test(entry) && !entryContinuation.test(entry)) &&
    entries.includes(normalizedValue(text));
}

function interpretUnfamiliarValue(evidence: Omit<AiExtractedMedicalItem, "text">, text: string, sectionText: string): AiMedicalItemValidation {
  const { category, sourceText, documentId, pageNumber } = evidence;
  const citedItems = extractMedicalInformation(documentId, [{ text: sectionText, pageNumber, method: "Selectable text" }])
    .filter((item) => item.sourceText.trim() === sourceText || item.sourceSentence === sourceText ||
      (category === "allergies" && /^(?:nka|nkda)\.?$/i.test(sourceText) &&
        matchesAllergyStatement(item, sourceText) && item.sourceText.trimEnd().endsWith(sourceText)));
  const structured = citedItems.find((item) => item.category === category && normalizedValue(item.text) === normalizedValue(text)) ?? citedItems[0];

  if (structured) {
    if (structured.category === category) {
      const isAllergyStatement = matchesAllergyStatement(structured, text);
      const matches = isAllergyStatement || normalizedValue(structured.text) === normalizedValue(text);
      const matchesSingleEntry = matches && !/[;\n\r]/.test(structured.text) &&
        (category !== "medications" || (!qualifiedWording.test(structured.text) && !medicationStatus.test(structured.text)));
      if (!structured.reviewReasons.length && (matchesSingleEntry || matchesIndependentListEntry(structured, text))) {
        return { valid: true, item: {
          ...evidence,
          ...(structured.conditionStatus && { conditionStatus: structured.conditionStatus }),
          ...(structured.medicationStatus && { medicationStatus: structured.medicationStatus }),
          text: isAllergyStatement ? structured.text : text,
        } };
      }
      if (matches || containsDocumentedValue(structured.text, text)) {
        return { valid: false, review: { ...evidence, proposedValue: text, reason: "uncertain-interpretation" } };
      }
    }
    return { valid: false, reason: "unsupported-finding" };
  }

  if (quotesWholeSentence(sectionText, sourceText) && supportsFinding(category, text, sourceText)) {
    return { valid: true, item: { ...evidence, text } };
  }

  const flatten = (value: string) => value.replace(/\s+/g, " ");
  const referencesPatientDocument = /^(?:the )?(?:patient|(?:discharge )?note|chart|record) /i.test(sourceText);
  if (referencesPatientDocument && !qualifiedWording.test(sourceText) &&
      !/\b(?:family|mother|father|sister|brother|sibling|parent|grandparent|daughter|son|spouse|example)\b/i.test(sourceText) &&
      !Object.values(assertionCues).some((cue) => cue.test(sourceText)) &&
      quotesWholeSentence(flatten(sectionText), flatten(sourceText)) && containsDocumentedValue(sourceText, text)) {
    return { valid: false, review: { ...evidence, proposedValue: text, reason: "uncertain-interpretation" } };
  }
  return { valid: false, reason: "unsupported-finding" };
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

  if (matchesNarrativeDemo(document.sections)) {
    const result = interpretNarrativeDemoValue(category, text, sourceText);
    if (result.status === "accepted") return { valid: true, item: { ...evidence, text: result.value } };
    if (result.status === "review") return { valid: false, review: { ...evidence, proposedValue: text, reason: result.reason } };
  } else {
    return interpretUnfamiliarValue(evidence, text, sectionText);
  }

  return { valid: false, reason: "unsupported-finding" };
}
