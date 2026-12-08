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
  "social history", "vital signs",
]);

const listMarker = /^\s*(?:[-*•–—]|\d+[.)])\s+/u;
const missingText = /^(?:not documented|not recorded|not listed|not identified|not provided|not available|n\/a)\.?$/i;
const uncertainText = /\b(?:possible|possibly|probable|suspect(?:ed)?|unknown|uncertain|unclear|unconfirmed|questionable|rule out|denies|no history of|not taking)\b|\?/i;
const doseFragment = /^(?:\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|units?)\b|(?:once|twice|three times|four times|every)\s+|(?:daily|weekly|as needed|by mouth)\b)/i;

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
    (separator !== -1 && /^[a-z][a-z0-9 &/()-]{1,55}$/i.test(name));

  return { category, inline, boundary };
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
    // Require a heading on each page so a page break cannot carry findings into unrelated text.
    let category: Category | undefined;
    let previous: ExtractedMedicalItem | undefined;
    let afterBlank = false;
    let offset = 0;
    const lines = section.text.split(/(\r\n|\n|\r)/);

    for (let index = 0; index < lines.length; index += 2) {
      const line = lines[index];
      const start = offset;
      const end = start + line.length;
      offset = end + (lines[index + 1]?.length ?? 0);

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
      if (missingText.test(text)) {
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
  });

  for (const item of results) {
    if (item.category === "allergies") recognizeAllergyStatement(item);
  }
  return results;
}
