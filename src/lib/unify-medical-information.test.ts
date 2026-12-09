import assert from "node:assert/strict";
import test from "node:test";
import { validateAiMedicalItem, type AiExtractedMedicalItem } from "./ai-medical-extraction.ts";
import type { ExtractedMedicalItem } from "./extract-medical-information.ts";
import { unifyMedicalInformation } from "./unify-medical-information.ts";

const documentId = "synthetic-discharge-note";

function ruleItem(overrides: Partial<ExtractedMedicalItem> = {}): ExtractedMedicalItem {
  const sourceText = overrides.sourceText ?? "Diagnosis: Asthma.";
  return {
    documentId,
    category: "conditions",
    text: "Asthma",
    sourceText,
    pageNumber: 1,
    method: "PDF text",
    sectionIndex: 0,
    sourceStart: 0,
    sourceEnd: sourceText.length,
    reviewReasons: [],
    ...overrides,
  };
}

function aiItem(overrides: Partial<AiExtractedMedicalItem> = {}): AiExtractedMedicalItem {
  return {
    documentId,
    category: "conditions",
    text: "asthma",
    sourceText: "The patient was diagnosed with asthma.",
    pageNumber: 2,
    method: "AI-assisted",
    humanVerified: false,
    requiresHumanVerification: true,
    ...overrides,
  };
}

test("unifies matching findings and retains exact evidence from each method and page", () => {
  const ocrReason = "OCR text needs verification against the original.";
  const rule = ruleItem({ sourceText: "Diagnosis:\nAsthma.", method: "OCR", reviewReasons: [ocrReason] });
  const ai = aiItem({ text: "  asthma ", sourceText: "The patient was\t diagnosed with asthma." });
  const repeatedQuote = aiItem({ sourceText: rule.sourceText, pageNumber: rule.pageNumber });
  const result = unifyMedicalInformation([rule, rule], { items: [ai, ai, repeatedQuote], needsReview: [] });

  assert.equal(result.items.length, 1);
  const [finding] = result.items;
  assert.equal(finding.documentId, documentId);
  assert.equal(finding.category, "conditions");
  assert.equal(finding.method, "both");
  assert.equal(finding.requiresHumanVerification, true);
  assert.equal(finding.humanVerified, false);
  assert.deepEqual(finding.reviewReasons, [ocrReason]);
  assert.deepEqual(finding.evidence.map(({ documentId, method, pageNumber, sourceText }) =>
    ({ documentId, method, pageNumber, sourceText })), [
    { documentId, method: "OCR", pageNumber: 1, sourceText: rule.sourceText },
    { documentId, method: "AI-assisted", pageNumber: 2, sourceText: ai.sourceText },
    { documentId, method: "AI-assisted", pageNumber: 1, sourceText: rule.sourceText },
  ]);
  assert.deepEqual(result.needsReview, []);
});

test("identical text in different documents or categories stays separate", () => {
  const result = unifyMedicalInformation([
    ruleItem({ category: "medications", text: "penicillin", sourceText: "Medication history: penicillin." }),
  ], {
    items: [
      aiItem({ category: "medications", text: "penicillin", sourceText: "Medication history: penicillin.",
        documentId: "synthetic-other-document", pageNumber: undefined }),
      aiItem({ category: "allergies", text: "penicillin", sourceText: "The patient is allergic to penicillin." }),
    ],
    needsReview: [],
  });
  assert.deepEqual(result.items.map(({ category, documentId, method }) => [category, documentId, method]), [
    ["medications", documentId, "rule-based"],
    ["medications", "synthetic-other-document", "AI"],
    ["allergies", documentId, "AI"],
  ]);
  assert.equal(result.items[1].evidence[0].pageNumber, undefined);
});

test("matches the same follow-up instruction while preserving a different time or destination", () => {
  const text = "Follow up with primary care in two weeks";
  const result = unifyMedicalInformation([
    ruleItem({ category: "follow-up", text, sourceText: `${text}.` }),
  ], {
    items: [
      aiItem({ category: "follow-up", text: text.toLowerCase(), sourceText: `The note says: ${text}.` }),
      aiItem({ category: "follow-up", text: "Follow up with primary care in one week",
        sourceText: "Follow up with primary care in one week." }),
      aiItem({ category: "follow-up", text: "Follow up with urology in two weeks",
        sourceText: "Follow up with urology in two weeks." }),
    ],
    needsReview: [],
  });
  assert.deepEqual(result.items.map(({ text, method }) => [text, method]), [
    [text, "both"],
    ["Follow up with primary care in one week", "AI"],
    ["Follow up with urology in two weeks", "AI"],
  ]);
});

test("reports conflicting medication doses without merging doses, instructions, or statuses", () => {
  const medication = ruleItem({
    category: "medications", text: "ramipril 5 mg daily", sourceText: "New: ramipril 5 mg daily.", medicationStatus: "new",
  });
  const differentDose = aiItem({
    category: "medications", text: "ramipril 10 mg daily", sourceText: "New: ramipril 10 mg daily.", medicationStatus: "new",
  });
  const otherInstruction = { ...differentDose, text: "ramipril 5 mg twice daily", sourceText: "New: ramipril 5 mg twice daily." };
  const discontinued = { ...differentDose, text: medication.text, sourceText: "Discontinued: ramipril 5 mg daily.",
    medicationStatus: "discontinued" as const };
  const result = unifyMedicalInformation([medication], {
    items: [differentDose, otherInstruction, discontinued],
    needsReview: [],
  });

  assert.equal(result.items.length, 4);
  assert.deepEqual(result.items.map(({ text, medicationStatus }) => [text, medicationStatus]), [
    ["ramipril 5 mg daily", "new"],
    ["ramipril 10 mg daily", "new"],
    ["ramipril 5 mg twice daily", "new"],
    ["ramipril 5 mg daily", "discontinued"],
  ]);
  assert.deepEqual(result.medicationDoseConflicts, [[result.items[0], result.items[1]]]);
});

test("retains diagnosis uncertainty, even when the qualifier only appears in the citation and review reason", () => {
  const reason = "The source wording is uncertain or qualified.";
  const result = unifyMedicalInformation([
    ruleItem({ text: "Likely asthma", sourceText: "Diagnosis: Likely asthma.", reviewReasons: [reason] }),
    ruleItem({ sourceText: "Assessment: Possibly asthma.", reviewReasons: [reason] }),
    ruleItem({ conditionStatus: "pre-existing", sourceText: "History: Asthma." }),
  ], { items: [aiItem()], needsReview: [] });

  assert.deepEqual(result.items.map(({ text, conditionStatus, reviewReasons }) => [text, conditionStatus, reviewReasons]), [
    ["Likely asthma", undefined, [reason]],
    ["Asthma", undefined, [reason]],
    ["Asthma", "pre-existing", []],
    ["asthma", undefined, []],
  ]);
});

test("unifies explicit NKDA equivalents while keeping NKA separate", () => {
  const result = unifyMedicalInformation([
    ruleItem({ category: "allergies", text: "No Known Drug Allergies", sourceText: "Allergies: NKDA.",
      allergyStatement: "no-known-drug-allergies" }),
  ], {
    items: [
      aiItem({ category: "allergies", text: "NKDA", sourceText: "NKDA" }),
      aiItem({ category: "allergies", text: "NKA", sourceText: "NKA" }),
    ],
    needsReview: [],
  });

  assert.deepEqual(result.items.map(({ allergyStatement, method }) => [allergyStatement, method]), [
    ["no-known-drug-allergies", "both"],
    ["no-known-allergies", "AI"],
  ]);
});

test("keeps evidence-supported AI reviews separate and excludes rejected candidates", () => {
  const note = "The note mentions asthma.";
  const diagnosis = "The patient was diagnosed with asthma.";
  const document = { documentId, sections: [{ pageNumber: 2, text: `${note}\n${diagnosis}` }] };
  const accepted = validateAiMedicalItem(aiItem(), document);
  const review = validateAiMedicalItem(aiItem({ sourceText: note }), document);
  const fabricated = aiItem({ text: "diabetes", sourceText: "The patient has diabetes." });
  const rejected = validateAiMedicalItem(fabricated, document);
  assert.ok(accepted.valid);
  assert.ok(!review.valid && "review" in review);
  assert.deepEqual(rejected, { valid: false, reason: "quotation-not-found" });

  const validated = { items: [accepted.item], needsReview: [review.review], rejected: [fabricated] };
  const result = unifyMedicalInformation([ruleItem()], validated);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].method, "both");
  assert.deepEqual(result.items[0].evidence.map(({ sourceText }) => sourceText), ["Diagnosis: Asthma.", diagnosis]);
  assert.deepEqual(result.needsReview, [review.review]);
  assert.equal(result.needsReview[0].sourceText, note);
  assert.equal(result.needsReview[0].requiresHumanVerification, true);
  assert.equal(result.needsReview[0].humanVerified, false);
});

test("preserves rule-based findings when AI failed, did not run, or returned an empty result", () => {
  for (const ai of [null, undefined, { items: [], needsReview: [] }]) {
    const result = unifyMedicalInformation([ruleItem()], ai);
    assert.equal(result.items.length, 1);
    assert.equal(result.items[0].method, "rule-based");
    assert.equal(result.items[0].requiresHumanVerification, true);
    assert.deepEqual(result.needsReview, []);
    assert.deepEqual(result.medicationDoseConflicts, []);
  }
});
