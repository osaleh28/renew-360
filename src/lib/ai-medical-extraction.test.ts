import assert from "node:assert/strict";
import test from "node:test";
import {
  type AiExtractedMedicalItem,
  type MedicalExtractionDocument,
  validateAiMedicalItem,
} from "./ai-medical-extraction.ts";

const documentId = "synthetic-discharge-note";
const diagnosis = "The patient was diagnosed with asthma.";
const medication = "The patient was prescribed cetirizine 5 mg daily.";
const allergy = "The patient is allergic to latex.";
const followUp = "The patient should follow up with primary care in two weeks.";
const qualifiedDiagnosis = "The patient was diagnosed with possible pneumonia.";
const negatedDiagnosis = "The patient has a diagnosis of asthma that was entered in error.";
const familyHistory = "The patient's sibling was diagnosed with diabetes.";
const quotedHypothetical = "For example, the patient was diagnosed with heart failure.";
const source: MedicalExtractionDocument = {
  documentId,
  sections: [
    { pageNumber: 1, text: `  ${diagnosis}  ${medication}\r\n${qualifiedDiagnosis} ${negatedDiagnosis}\n${familyHistory} ${quotedHypothetical}` },
    { pageNumber: 2, text: `${allergy}\n${followUp}` },
    { pageNumber: 3, text: "" },
  ],
};

const conditionItem: AiExtractedMedicalItem = {
  category: "conditions",
  text: "asthma",
  sourceText: diagnosis,
  documentId,
  pageNumber: 1,
  method: "AI-assisted",
  humanVerified: false,
  requiresHumanVerification: true,
};

test("accepts explicitly supported findings in all four categories and preserves the source", () => {
  const originalText = source.sections.map(({ text }) => text);
  const findings: AiExtractedMedicalItem[] = [
    conditionItem,
    { ...conditionItem, category: "medications", text: "cetirizine 5 mg daily", sourceText: medication },
    { ...conditionItem, category: "allergies", text: "latex", sourceText: allergy, pageNumber: 2 },
    { ...conditionItem, category: "follow-up", text: "should follow up with primary care in two weeks", sourceText: followUp, pageNumber: 2 },
  ];

  for (const item of findings) {
    assert.deepEqual(validateAiMedicalItem({ ...item, requiresHumanVerification: undefined }, source), {
      valid: true, item,
    });
  }
  assert.deepEqual(source.sections.map(({ text }) => text), originalText);
});

test("accepts an unpaged allergy statement without inventing a page number", () => {
  const text = "No known drug allergies";
  const sourceText = `${text}.`;
  const item: AiExtractedMedicalItem = {
    ...conditionItem, category: "allergies", text, sourceText, pageNumber: undefined,
  };
  const unpagedSource = { documentId, sections: [{ text: sourceText }] };
  assert.deepEqual(validateAiMedicalItem(item, unpagedSource), { valid: true, item });
  assert.deepEqual(validateAiMedicalItem({ ...item, pageNumber: 1 }, unpagedSource), {
    valid: false, reason: "invalid-page",
  });
});

test("resolves spaces, line breaks, and tabs to the exact original span", () => {
  const sourceText = "The patient was prescribed cetirizine\t5  mg daily.";
  const document = { documentId, sections: [{ pageNumber: 1,
    text: `\t Synthetic note.\r\n\t${sourceText}  \nEnd of note.`,
  }] };
  const item = { ...conditionItem, category: "medications", text: "cetirizine\t5  mg daily", sourceText };

  for (const quotation of [sourceText.replace(/\s+/g, " "), sourceText.replace(/\s+/g, "  "),
    sourceText.replace(/\s+/g, "\t"), sourceText.replace(/\s+/g, "\r\n")]) {
    assert.deepEqual(validateAiMedicalItem({ ...item, sourceText: `\t${quotation}\n` }, document), { valid: true, item });
  }
});

test("rejects multiple matching spans on the cited page even if one is an exact match", () => {
  const whitespaceVariant = diagnosis.replace("diagnosed with", "diagnosed\twith");
  for (const sections of [
    [{ pageNumber: 1, text: `${diagnosis}\n${whitespaceVariant}` }],
    [{ pageNumber: 1, text: diagnosis }, { pageNumber: 1, text: whitespaceVariant }],
  ]) {
    assert.deepEqual(validateAiMedicalItem(conditionItem, { documentId, sections }), {
      valid: false, reason: "ambiguous-quotation",
    });
  }

  const otherPage = [{ pageNumber: 1, text: diagnosis }, { pageNumber: 2, text: whitespaceVariant }];
  assert.deepEqual(validateAiMedicalItem(conditionItem, { documentId, sections: otherPage }), {
    valid: true, item: conditionItem,
  });
});

test("rejects diagnoses unsupported by genuine quotations", () => {
  const unsupported = [
    { text: "diabetes" },
    { text: "pneumonia", sourceText: qualifiedDiagnosis },
    { text: "possible pneumonia", sourceText: qualifiedDiagnosis },
    { text: "asthma that was entered in error", sourceText: negatedDiagnosis },
    { text: "diabetes", sourceText: familyHistory },
    { text: "heart failure", sourceText: "the patient was diagnosed with heart failure." },
  ];
  for (const fields of unsupported) {
    assert.deepEqual(validateAiMedicalItem({ ...conditionItem, ...fields }, source), {
      valid: false, reason: "unsupported-finding",
    });
  }
});

test("rejects wrong categories for a genuine quotation and altered medication details", () => {
  const wrongDose = { ...conditionItem, category: "medications", text: "cetirizine 10 mg daily", sourceText: medication };
  for (const item of [{ ...conditionItem, category: "allergies" }, wrongDose,
    { ...wrongDose, sourceText: medication.replace(/ /g, "\t") },
    { ...wrongDose, text: "cetirizine 5 mg twice daily" }]) {
    assert.deepEqual(validateAiMedicalItem(item, source), { valid: false, reason: "unsupported-finding" });
  }
});

test("keeps qualified entries and ambiguous medication continuations out of accepted findings", () => {
  for (const [category, sourceText, text] of [
    ["conditions", "PMH: Possible asthma; seasonal allergic rhinitis.", "seasonal allergic rhinitis"],
    ["conditions", "PMH: Asthma; denies seasonal allergic rhinitis.", "seasonal allergic rhinitis"],
    ["medications", "Meds: Previously took budesonide; cetirizine 10 mg as needed.", "cetirizine 10 mg as needed"],
    ["medications", "Meds: Not taking budesonide; cetirizine 10 mg as needed.", "cetirizine 10 mg as needed"],
    ["medications", "Meds: cetirizine; 10 mg as needed.", "cetirizine"],
  ]) {
    const document = { documentId, sections: [{ text: sourceText, pageNumber: 1 }] };
    const result = validateAiMedicalItem({ ...conditionItem, category, text, sourceText }, document);
    assert.equal(result.valid, false, sourceText);
  }
});

test("never upgrades an explicit NKA statement to NKDA or vice versa", () => {
  for (const [abbreviation, supported, unsupported] of [
    ["NKA", "No Known Allergies", "No Known Drug Allergies"],
    ["NKDA", "No Known Drug Allergies", "No Known Allergies"],
  ]) {
    const sourceText = `Allergies: ${abbreviation}`;
    const document = { documentId, sections: [{ text: sourceText, pageNumber: 1 }] };
    const candidate = { ...conditionItem, category: "allergies", sourceText };
    assert.deepEqual(validateAiMedicalItem({ ...candidate, text: abbreviation }, document), {
      valid: true, item: { ...candidate, text: supported },
    });
    assert.deepEqual(validateAiMedicalItem({ ...candidate, text: unsupported }, document), {
      valid: false, reason: "unsupported-finding",
    });
  }
});

test("rejects fabricated or edited source quotations", () => {
  for (const sourceText of ["The patient was diagnosed with diabetes.", diagnosis.toUpperCase(),
    diagnosis.replace(".", "!"), medication.replace("5 mg", "10  mg"), medication.replace("5 mg", "5\t mcg"),
    medication.replace("5 mg", "5mg")]) {
    assert.deepEqual(validateAiMedicalItem({ ...conditionItem, sourceText }, source), {
      valid: false, reason: "quotation-not-found",
    });
  }
});

test("checks the document ID and requires the quotation on its cited page", () => {
  assert.deepEqual(validateAiMedicalItem({ ...conditionItem, documentId: "another-document" }, source), {
    valid: false, reason: "document-mismatch",
  });
  for (const pageNumber of [2, 3]) {
    assert.deepEqual(validateAiMedicalItem({ ...conditionItem, pageNumber }, source), {
      valid: false, reason: "quotation-not-found",
    });
  }
  assert.deepEqual(validateAiMedicalItem({ ...conditionItem, sourceText: diagnosis.replace(/ /g, "\t"), pageNumber: 2 }, source), {
    valid: false, reason: "quotation-not-found",
  });
  for (const pageNumber of [undefined, null, 0, -1, 1.5, "1", NaN, Infinity, 4]) {
    assert.deepEqual(validateAiMedicalItem({ ...conditionItem, pageNumber }, source), {
      valid: false, reason: "invalid-page",
    });
  }
});

test("rejects malformed fields and unsupported category IDs", () => {
  for (const fields of [{ text: " " }, { sourceText: undefined }, { documentId: "" },
    { method: "OCR" }, { humanVerified: undefined }, { humanVerified: true }, { requiresHumanVerification: false }]) {
    assert.deepEqual(validateAiMedicalItem({ ...conditionItem, ...fields }, source), {
      valid: false, reason: "invalid-fields",
    });
  }
  for (const category of [undefined, "diagnoses", "toString"]) {
    assert.deepEqual(validateAiMedicalItem({ ...conditionItem, category }, source), {
      valid: false, reason: "invalid-category",
    });
  }
});
