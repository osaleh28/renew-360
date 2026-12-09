import assert from "node:assert/strict";
import test from "node:test";
import { adaptUnifiedMedicalComparison } from "./adapt-unified-medical-comparison.ts";
import { validateAiMedicalItem, type AiExtractedMedicalItem } from "./ai-medical-extraction.ts";
import { compareMedicalDocuments } from "./compare-medical-documents.ts";
import { extractMedicalInformation } from "./extract-medical-information.ts";
import { unifyMedicalInformation } from "./unify-medical-information.ts";

const first = { id: "synthetic-first", name: "Fictional discharge note" };
const second = { id: "synthetic-second", name: "Fictional follow-up note" };
const pdf = "Selectable text" as const;
const verification = { humanVerified: false, requiresHumanVerification: true } as const;
const rulePage = { pageNumber: 2, text: "Medical Conditions: Asthma\nAllergies: Latex", method: pdf };
const exactAiQuote = "The patient was diagnosed\r\nwith asthma.";
const aiPage = { pageNumber: 4, text: `Synthetic note. ${exactAiQuote}`, method: pdf };
const accepted: AiExtractedMedicalItem = {
  category: "conditions", text: "asthma", sourceText: exactAiQuote, documentId: first.id, pageNumber: 4,
  method: "AI-assisted", ...verification,
};

test("converts accepted findings and retains every exact citation alongside the original offsets", () => {
  const rules = extractMedicalInformation(first.id, [rulePage]);
  const result = unifyMedicalInformation(rules, { items: [accepted], needsReview: [] });
  const { comparisonDocument, provenance } = adaptUnifiedMedicalComparison(first, result);
  assert.equal(comparisonDocument.id, first.id);
  assert.equal(comparisonDocument.name, first.name);
  assert.equal(comparisonDocument.items.length, 2);
  const [asthma] = comparisonDocument.items;
  assert.equal(asthma.text, rules[0].text);
  assert.equal(asthma.extractionMethod, "both");
  assert.equal(asthma.humanVerified, false);
  assert.equal(asthma.requiresHumanVerification, true);
  assert.deepEqual(asthma.reviewReasons, ["AI-assisted extraction requires human verification."]);
  assert.equal(provenance[0].comparisonItem, asthma);
  assert.deepEqual(provenance[0].finding.evidence.map(({ documentId, method, pageNumber, sourceText }) =>
    [documentId, method, pageNumber, sourceText]), [
    [first.id, "PDF text", 2, rules[0].sourceText],
    [first.id, "AI-assisted", 4, exactAiQuote],
  ]);
  assert.equal(rulePage.text.slice(asthma.sourceStart, asthma.sourceEnd), asthma.sourceText);
});

test("projects AI-only findings with real original source offsets and preserves their AI provenance", () => {
  const source = { documentId: first.id, sections: [rulePage, { ...aiPage, method: "OCR" as const }] };
  const result = unifyMedicalInformation([], { items: [accepted], needsReview: [] });
  const { comparisonDocument, provenance } = adaptUnifiedMedicalComparison(first, result, source);
  const [asthma] = comparisonDocument.items;
  assert.equal(asthma.method, "OCR");
  assert.equal(asthma.extractionMethod, "AI");
  assert.equal(asthma.sectionIndex, 1);
  assert.equal(asthma.pageNumber, 4);
  assert.equal(aiPage.text.slice(asthma.sourceStart, asthma.sourceEnd), exactAiQuote);
  assert.deepEqual(provenance[0].finding, result.items[0]);
  assert.equal(asthma.humanVerified, false);
  assert.equal(asthma.requiresHumanVerification, true);
});

test("keeps documents separate and excludes findings that carry a foreign citation", () => {
  const result = unifyMedicalInformation([
    ...extractMedicalInformation(first.id, [rulePage]),
    ...extractMedicalInformation(second.id, [{ ...rulePage, pageNumber: 7 }]),
  ]);
  const [asthma, , foreignAsthma] = result.items;
  const mixed = { ...asthma, evidence: [...asthma.evidence, ...foreignAsthma.evidence] };
  const combined = { ...result, items: [...result.items, mixed] };
  for (const [document, page] of [[first, 2], [second, 7]] as const) {
    const adapted = adaptUnifiedMedicalComparison(document, combined);
    assert.equal(adapted.provenance.length, 2);
    for (const { finding } of adapted.provenance) {
      assert.equal(finding.documentId, document.id);
      assert.ok(finding.evidence.every(({ documentId, pageNumber }) => documentId === document.id && pageNumber === page));
    }
    assert.equal(adapted.comparisonDocument.items.length, 2);
  }
});

test("keeps human-review AI items separate and never includes rejected candidates", () => {
  const validQuote = "The patient was diagnosed with asthma.";
  const reviewQuote = "The note mentions asthma.";
  const sections = [{ ...aiPage, text: `${validQuote} ${reviewQuote}` }];
  const source = { documentId: first.id, sections };
  const validated = validateAiMedicalItem({ ...accepted, sourceText: validQuote }, source);
  const uncertain = validateAiMedicalItem({ ...accepted, sourceText: reviewQuote }, source);
  const rejected = validateAiMedicalItem({ ...accepted, sourceText: "Invented evidence." }, source);
  assert.ok(validated.valid);
  assert.ok(!uncertain.valid && "review" in uncertain);
  assert.deepEqual(rejected, { valid: false, reason: "quotation-not-found" });
  const result = unifyMedicalInformation([], {
    items: [validated.item],
    needsReview: [uncertain.review, { ...uncertain.review, documentId: second.id }],
  });
  const adapted = adaptUnifiedMedicalComparison(first, result, source);
  assert.deepEqual(adapted.needsReview, [uncertain.review]);
  assert.deepEqual(adapted.comparisonDocument.items.map(({ sourceText }) => sourceText), [validQuote]);
  assert.equal(adapted.provenance.length, 1);
});

test("preserves conflicting medication instructions and statuses without choosing a version", () => {
  const page = { pageNumber: 1, text: "Medications: ramipril 5 mg daily", method: pdf };
  const [ramipril] = extractMedicalInformation(first.id, [page]);
  const aiQuote = "The patient takes ramipril 10 mg daily.";
  const ai = { ...accepted, category: "medications", text: "ramipril 10 mg daily", sourceText: aiQuote,
    medicationStatus: "new" } as const;
  const discontinued = { ...ai, text: "ramipril 20 mg daily", sourceText: "Discontinued: ramipril 20 mg daily.",
    medicationStatus: "discontinued" } as const;
  const result = unifyMedicalInformation([{ ...ramipril, medicationStatus: "new" }], { items: [ai, discontinued], needsReview: [] });
  const source = { documentId: first.id, sections: [page, { ...aiPage, text: aiQuote }] };
  const adapted = adaptUnifiedMedicalComparison(first, result, source);
  assert.deepEqual(adapted.comparisonDocument.items.map(({ text, medicationStatus }) => [text, medicationStatus]),
    [["ramipril 5 mg daily", "new"], ["ramipril 10 mg daily", "new"]]);
  assert.deepEqual(adapted.medicationDoseConflicts, result.medicationDoseConflicts);
  assert.equal(adapted.medicationDoseConflicts.length, 1);
  assert.equal(adapted.provenance[2].withheldReason, "discontinued-medication");
  assert.deepEqual(adapted.provenance[2].finding, result.items[2]);
});

test("retains qualified diagnoses for review even when only the source or metadata is qualified", () => {
  const ruled = extractMedicalInformation(first.id, [{ ...rulePage, text: "Medical Conditions: Likely asthma\nMedical Conditions: Diabetes" }]);
  const [likely, diabetes] = ruled;
  const result = unifyMedicalInformation([
    likely,
    { ...diabetes, reviewReasons: ["Source describes this diagnosis as uncertain."] },
    { ...likely, text: "Asthma", reviewReasons: [] },
  ]);
  const adapted = adaptUnifiedMedicalComparison(first, result);
  assert.deepEqual(adapted.comparisonDocument.items, []);
  assert.deepEqual(adapted.provenance.map(({ withheldReason }) => withheldReason),
    ["source-needs-review", "source-needs-review", "source-needs-review"]);
  assert.deepEqual(adapted.provenance.map(({ finding }) => finding), result.items);
});

test("keeps incomplete source information and missing categories from becoming invented entries", () => {
  const result = unifyMedicalInformation([], { items: [accepted], needsReview: [] });
  const incompleteSources = [
    undefined,
    { documentId: second.id, sections: [aiPage] },
    { documentId: first.id, sections: [{ ...aiPage, pageNumber: 3 }] },
    { documentId: first.id, sections: [{ ...aiPage, text: `${exactAiQuote} ${exactAiQuote}` }] },
  ];
  for (const source of incompleteSources) {
    const adapted = adaptUnifiedMedicalComparison(first, result, source);
    assert.deepEqual(adapted.comparisonDocument.items, []);
    assert.deepEqual(adapted.provenance, [{ finding: result.items[0], withheldReason: "source-location-unavailable" }]);
  }
  const missingValue = { ...result.items[0], text: " " };
  const incomplete = adaptUnifiedMedicalComparison(first, { ...result, items: [missingValue] });
  assert.deepEqual(incomplete.provenance, [{ finding: missingValue, withheldReason: "missing-value" }]);
  assert.deepEqual(incomplete.comparisonDocument.items, []);
  const rules = unifyMedicalInformation(extractMedicalInformation(first.id, [rulePage]));
  const stale = adaptUnifiedMedicalComparison(first, rules, {
    documentId: first.id, sections: [{ ...rulePage, text: "An unrelated page." }],
  });
  assert.deepEqual(stale.comparisonDocument.items, []);
  assert.ok(stale.provenance.every(({ withheldReason }) => withheldReason === "source-location-unavailable"));
  const populated = adaptUnifiedMedicalComparison(first, result, { documentId: first.id, sections: [aiPage] });
  const empty = adaptUnifiedMedicalComparison(second, result);
  const compared = compareMedicalDocuments(populated.comparisonDocument, empty.comparisonDocument);
  assert.equal(compared.findings[0].type, "present-in-one");
  assert.match(compared.findings[0].description, /identified in only one document/);
  assert.deepEqual(compared.findings[0].document2.items, []);
  assert.deepEqual(compared.coverage[1].unavailable, ["conditions", "medications", "allergies", "follow-up"]);
});
