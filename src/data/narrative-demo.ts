import type { AiExtractedMedicalItem, MedicalExtractionDocument } from "../lib/ai-medical-extraction";

const history = "The discharge note records a history of migraine and gastroesophageal reflux\ndisease.";
const medications = "The fictional team documented omeprazole 20 mg daily and acetaminophen\nas needed on the discharge medication list.";
const allergy = "The patient reported a rash with penicillin.";
const followUp = "A primary care visit in two weeks\nand a call to the fictional clinic to confirm the appointment were documented.";

// Exact selectable text of fixtures/medical-extraction/03-unstructured-discharge-note.pdf.
export const narrativeDemo: MedicalExtractionDocument = {
  documentId: "synthetic-discharge-note-03",
  sections: [{
    pageNumber: 1,
    text: [
      "Unstructured Discharge Note",
      "Fictional demonstration record - synthetic information only",
      `${history} ${medications}`,
      `${allergy} ${followUp}`,
    ].join("\n"),
  }],
};

export function matchesNarrativeDemo(sections: MedicalExtractionDocument["sections"]): boolean {
  return sections.length === 1 && sections[0].pageNumber === narrativeDemo.sections[0].pageNumber &&
    sections[0].text === narrativeDemo.sections[0].text;
}

type Finding = Pick<AiExtractedMedicalItem, "category" | "text" | "sourceText">;

// Reviewed claims for this fixture. This list validates model output and is never sent to the provider.
export const narrativeDemoFindings: readonly Finding[] = [
  { category: "conditions", text: "migraine", sourceText: history },
  {
    category: "conditions", text: "gastroesophageal reflux disease", sourceText: history,
  },
  { category: "medications", text: "omeprazole 20 mg daily", sourceText: medications },
  { category: "medications", text: "acetaminophen as needed", sourceText: medications },
  { category: "allergies", text: "rash with penicillin", sourceText: allergy },
  {
    category: "follow-up", text: "primary care visit in two weeks", sourceText: followUp,
  },
  {
    category: "follow-up", text: "call to the fictional clinic to confirm the appointment", sourceText: followUp,
  },
];

/** Describes a failed fixture evidence check without returning any source text. */
export function describeNarrativeDemoEvidenceMismatch(category: unknown, sourceText: unknown) {
  const flatten = (text: string) => text.trim().replace(/\s+/g, " ");
  const normalizedSourceText = typeof sourceText === "string" ? flatten(sourceText) : undefined;
  const matchingFindings = narrativeDemoFindings.filter((finding) => flatten(finding.sourceText) === normalizedSourceText);
  if (matchingFindings.some((finding) => finding.category === category)) {
    return "value-mismatch";
  }
  return matchingFindings.length > 0
    ? "category-evidence-mismatch"
    : "unapproved-quotation-span";
}
