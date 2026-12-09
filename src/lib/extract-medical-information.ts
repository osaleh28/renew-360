import { extractDischargeSummaryPage } from "./extract-discharge-summary.ts";

export const medicalInformationCategories = [
  { id: "conditions", label: "Medical Conditions" },
  { id: "medications", label: "Medications" },
  { id: "allergies", label: "Allergies" },
  { id: "follow-up", label: "Follow-up Instructions" },
] as const;

type Category = (typeof medicalInformationCategories)[number]["id"];

type MedicalInformationSource = {
  text: string;
  pageNumber?: number;
  method: "Selectable text" | "OCR";
};

export type ExtractedMedicalItem = {
  category: Category;
  text: string;
  sourceText: string;
  documentId: string;
  sectionIndex: number;
  sourceStart: number;
  sourceEnd: number;
  sourceSentence?: string;
  conditionStatus?: "discharge diagnosis" | "pre-existing" | "developed during hospitalization";
  medicationStatus?: "unchanged" | "new" | "adjusted";
  requiresHumanVerification?: true;
  pageNumber?: number;
  method: "PDF text" | "OCR";
  allergyStatement?: "no-known-allergies" | "no-known-drug-allergies";
  reviewReasons: string[];
};

const headings = new Map<string, Category>([
  ["medical conditions", "conditions"],
  ["medical history", "conditions"],
  ["past medical history", "conditions"],
  ["pmh", "conditions"],
  ["pmhx", "conditions"],
  ["diagnoses", "conditions"],
  ["diagnosis", "conditions"],
  ["medications", "medications"],
  ["current medications", "medications"],
  ["discharge medications", "medications"],
  ["meds", "medications"],
  ["current meds", "medications"],
  ["discharge meds", "medications"],
  ["allergies", "allergies"],
  ["drug allergies", "allergies"],
  ["follow up", "follow-up"],
  ["f/u", "follow-up"],
  ["follow up instructions", "follow-up"],
  ["discharge instructions", "follow-up"],
]);

const otherHeadings = new Set([
  "assessment", "chief complaint", "family history", "hospital course", "laboratory results",
  "notes", "physical examination", "plan", "procedures", "results", "review of systems",
  "social history", "vital signs", "past surgical history", "surgical history", "immunizations",
  "differential diagnosis", "differential diagnoses", "problem list", "history of present illness",
]);

const listMarker = /^\s*(?:[-*•–—]|\d+[.)])\s+/u;
const missingText = /^(?:not documented|not recorded|not listed|not identified|not provided|not available|n\/a)\.?$/i;
const uncertainText = /\b(?:possible|possibly|probable|suspect(?:ed)?|unknown|uncertain|unclear|unconfirmed|questionable|rule out|denies|no history of|not taking)\b|\?/i;
const doseFragment = /^(?:\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|units?)\b|(?:once|twice|three times|four times|every)\s+|(?:daily|weekly|as needed|by mouth)\b)/i;
const excludedHistory = /^(?:no\b|denied?\b|denies\b|negative\b|without\b|never\b|(?:patient\s+)?report(?:s|ed)\b|symptoms?\b|possible\b|probable\b|suspect(?:ed)?\b|rule out\b|differential\b|(?:past |prior )?surg(?:ery|eries)\b)/i;
const instruction = /^(?:(?:list|include|indicate|describe|document|specify)\s|(?:e\.?g\.?|example[s]?|for example)\b)/i;
const historicalMedication = /\b(?:previous(?:ly)?|former(?:ly)?|discontinued|stopped|not taking|held|used to|no longer)\b/i;
const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

type DetailedSection = "history" | "medication-list" | "allergy-statements";

function detailedHeading(line: string): DetailedSection | undefined {
  const label = line.trim();
  if (/^childhood\s*(?:&|and)\s*adult\b/i.test(label)) return "history";
  if (/^(?:(?:current|discharge) )?medications?\s*\(/i.test(label)) return "medication-list";
  if (/^(?:medication|drug) allergies\s*(?:\/|and)\s*adverse reactions\s*:?(?:\s*)$/i.test(label)) return "allergy-statements";
}

function parenthesisBalance(text: string): number {
  return (text.match(/\(/g)?.length ?? 0) - (text.match(/\)/g)?.length ?? 0);
}

function normalizeHeading(text: string) {
  return text.trim()
    .replace(/^#{1,6}\s+/, "")
    .replace(/^(?:\*\*|__)|(?:\*\*|__)$/g, "")
    .trim()
    .toLowerCase()
    .replace(/[-–—]/g, " ")
    .replace(/\s+/g, " ");
}

function readHeading(line: string) {
  const separator = line.indexOf(":");
  const label = (separator === -1 ? line : line.slice(0, separator)).trim();
  const name = normalizeHeading(label);
  const category = headings.get(name);
  let inline = separator === -1 ? "" : line.slice(separator + 1).trim();

  // A markdown heading may close its bold markers after the colon.
  const bold = label.replace(/^#{1,6}\s+/, "").match(/^(?:\*\*|__)/)?.[0];
  if (bold && !label.endsWith(bold) && inline.startsWith(bold)) {
    inline = inline.slice(bold.length).trimStart();
  }

  const boundary = /^#{1,6}\s/.test(line.trimStart()) ||
    otherHeadings.has(name) ||
    /^(?:past |prior |previous )?(?:hospitalizations?|surgeries|surgery|family history|social history|review of systems|physical examination|assessment|differential diagnos(?:is|es))\s*(?:[/(]|$)/i.test(name) ||
    (separator !== -1 && /^[a-z][a-z0-9 &/()-]{1,55}$/i.test(name));

  return { category, inline, boundary };
}

function extractDetailedSection(section: DetailedSection, source: string, start: number, end: number, context: Pick<ExtractedMedicalItem, "documentId" | "sectionIndex" | "pageNumber" | "method">): ExtractedMedicalItem[] {
  const results: ExtractedMedicalItem[] = [];
  // Replace line breaks without changing offsets so sentences spanning PDF lines retain exact evidence.
  const block = source.slice(start, end).replace(/[\r\n]/g, " ");
  const category = section === "history" ? "conditions" : section === "medication-list" ? "medications" : "allergies";
  for (const { segment, index } of sentences.segment(block)) {
    const sentence = segment.trim();
    const sentenceStart = start + index + segment.length - segment.trimStart().length;
    const sentenceEnd = sentenceStart + sentence.length;
    const sourceSentence = source.slice(sentenceStart, sentenceEnd);
    const statement = sentence.replace(/[.!]$/, "");
    if (section === "allergy-statements") {
      if (/^(?:no known (?:drug )?allergies|nkda|nka)$/i.test(statement)) {
        results.push({ ...context, category, text: statement, sourceText: sourceSentence, sourceStart: sentenceStart,
          sourceEnd: sentenceEnd, reviewReasons: reviewReasons(statement, context.method) });
      }
      continue;
    }
    if (excludedHistory.test(statement) || instruction.test(statement) || uncertainText.test(statement) ||
        /\b(?:no known history|no history|den(?:y|ies|ied)|negative for|without)\b/i.test(statement) || parenthesisBalance(statement)) continue;

    const currentMedication = section === "medication-list" && /^(?:(?:the )?patient )?(?:also )?(?:uses|takes|is taking) (?:an? )?/i.exec(statement);
    if (section === "medication-list" && (historicalMedication.test(statement) || (!currentMedication && index > 0))) continue;

    const prefix = currentMedication ? currentMedication[0].length : 0;
    const entries = [...statement.slice(prefix).matchAll(/(?:[^,;()]|\([^()]*\))+/g)];
    // A detached dose or frequency makes the comma ambiguous. Do not emit a dose-less item.
    if (section === "medication-list" && entries.slice(1).some(([entry]) => doseFragment.test(entry.trim()))) continue;
    for (const entry of entries) {
      const fragment = entry[0].trim();
      const text = (section === "history" ? fragment.replace(/\s*\([^()]*\)\s*$/, "") : fragment).replace(/\s+/g, " ");
      // Free-form symptom narratives and differential statements are outside this list parser.
      if (!/^[a-z]/i.test(text) || excludedHistory.test(text) || instruction.test(text) ||
          (section === "medication-list" && !currentMedication && doseFragment.test(text)) ||
          /\b(?:symptoms?|differential|versus|suggests|suspect(?:ed)?|denies|negative|unconfirmed|possible)\b/i.test(fragment)) continue;
      const sourceStart = sentenceStart + prefix + entry.index + entry[0].length - entry[0].trimStart().length;
      const sourceEnd = sourceStart + fragment.length;
      results.push({ ...context, category, text, sourceText: source.slice(sourceStart, sourceEnd), sourceStart, sourceEnd,
        sourceSentence, reviewReasons: reviewReasons(text, context.method) });
    }
  }
  return results;
}

function reviewReasons(text: string, method: ExtractedMedicalItem["method"]) {
  const reasons: string[] = [];
  if (method === "OCR") reasons.push("OCR text needs verification against the original.");
  if (uncertainText.test(text) || /^none(?:\s+(?:reported|listed))?\.?$/i.test(text)) {
    reasons.push("The source wording is uncertain or qualified.");
  }
  return reasons;
}

function recognizeAllergyStatement(item: ExtractedMedicalItem) {
  const wording = item.text.toLowerCase().replace(/\.$/, "");

  if (wording === "nka" || wording === "no known allergies") {
    item.allergyStatement = "no-known-allergies";
    if (wording === "nka") item.text = "No Known Allergies";
  } else if (wording === "nkda" || wording === "no known drug allergies") {
    item.allergyStatement = "no-known-drug-allergies";
    if (wording === "nkda") item.text = "No Known Drug Allergies";
  } else if (
    /\b(?:nka|nkda)\b/i.test(item.text) ||
    /^(?:[A-Z]{2,6}|[A-Za-z]{1,3}(?:[./-][A-Za-z]{1,3})+)\.?$/.test(item.text)
  ) {
    item.reviewReasons.push("Verify the meaning of the allergy abbreviation in the original document.");
  }
}

export function extractMedicalInformation(
  documentId: string,
  sections: readonly MedicalInformationSource[],
): ExtractedMedicalItem[] {
  const results: ExtractedMedicalItem[] = [];

  sections.forEach((section, sectionIndex) => {
    const method = section.method === "OCR" ? "OCR" : "PDF text";
    const context = { documentId, sectionIndex, pageNumber: section.pageNumber, method } as const;
    const dischargeItems = extractDischargeSummaryPage(section.text, context);
    if (dischargeItems) {
      results.push(...dischargeItems);
      return;
    }
    // Require a heading on each page so a page break cannot carry findings into unrelated text.
    let category: Category | undefined;
    let previous: ExtractedMedicalItem | undefined;
    let afterBlank = false;
    let offset = 0;
    let detailed: { kind: DetailedSection; start?: number; end?: number } | undefined;
    let wrappedHeading = 0;
    function finishDetailed() {
      if (detailed?.start !== undefined && detailed.end !== undefined) {
        results.push(...extractDetailedSection(detailed.kind, section.text, detailed.start, detailed.end, context));
      }
      detailed = undefined;
    }
    const lines = section.text.split(/(\r\n|\n|\r)/);

    for (let index = 0; index < lines.length; index += 2) {
      const line = lines[index];
      const start = offset;
      const end = start + line.length;
      offset = end + (lines[index + 1]?.length ?? 0);

      if (wrappedHeading > 0 && line.trim()) {
        wrappedHeading += parenthesisBalance(line);
        continue;
      }
      wrappedHeading = 0;
      const details = detailedHeading(line);
      if (details) {
        finishDetailed();
        detailed = { kind: details };
        wrappedHeading = parenthesisBalance(line);
        category = undefined;
        previous = undefined;
        continue;
      }
      if (detailed) {
        const heading = readHeading(line);
        if (line.trim() && !heading.category && !heading.boundary && !instruction.test(line.trim())) {
          detailed.start ??= start;
          detailed.end = end;
          continue;
        }
        finishDetailed();
      }

      if (!line.trim()) {
        afterBlank = true;
        continue;
      }

      const beginsNewBlock = afterBlank;
      afterBlank = false;
      const marker = line.match(listMarker)?.[0];
      const heading = marker ? undefined : readHeading(line);
      const isMedicationDetail = category === "medications" && doseFragment.test(heading?.inline ?? "");
      if (heading?.category) {
        category = heading.category;
        previous = undefined;
      } else if ((heading?.boundary && !isMedicationDetail) || (beginsNewBlock && previous && !marker)) {
        category = undefined;
        previous = undefined;
      }
      if (!category) continue;

      const text = heading?.category ? heading.inline : line.slice(marker?.length ?? 0).trim();
      if (!text) continue;
      if (missingText.test(text) || instruction.test(text) || (category === "conditions" && excludedHistory.test(text))) {
        previous = undefined;
        continue;
      }

      const isContinuation = /^\s{2,}\S/.test(line) ||
        (category === "medications" && doseFragment.test(text));
      if (previous && !beginsNewBlock && !marker && !heading?.category && isContinuation) {
        previous.text += section.text.slice(previous.sourceEnd, start) + line;
        previous.sourceEnd = end;
        previous.sourceText = section.text.slice(previous.sourceStart, end);
        previous.reviewReasons = [
          ...reviewReasons(previous.text, method),
          "Review the grouping of these source lines.",
        ];
        continue;
      }

      previous = {
        category,
        text,
        sourceText: section.text.slice(start, end),
        documentId,
        sectionIndex,
        sourceStart: start,
        sourceEnd: end,
        pageNumber: section.pageNumber,
        method,
        reviewReasons: reviewReasons(text, method),
      };
      results.push(previous);
    }
    finishDetailed();
  });

  for (const item of results) {
    if (item.category === "allergies") recognizeAllergyStatement(item);
  }
  return results;
}
