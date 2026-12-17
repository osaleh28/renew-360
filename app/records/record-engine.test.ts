import assert from "node:assert/strict";
import test from "node:test";
import { askRenew } from "../../src/lib/ask-renew.ts";
import { analyzeRecords } from "../../src/lib/record-analysis.ts";
import { buildPassportHtml, buildPassportSections } from "../medbridge/passport-data.ts";
import { buildVisitQuestions, emptyVisitPreparation, readVisitPreparation } from "../visit-prep/visit-prep-data.ts";
import {
  addLibraryDocuments, discrepancyStatusLabels, emptyLibrary, getDiscrepancyStatus, maxLibraryCharacters, readDiscrepancyReviews, readRecordLibrary,
  removeLibraryDocument, sampleLibraryDocuments, updateLibraryDocument, type DiscrepancyReviews,
} from "./record-library.ts";

const patientId = "DEMO-001";
const sample = sampleLibraryDocuments(1000);
const analysis = analyzeRecords(sample);

test("the sample patient's records produce the conflicts the demo depends on", () => {
  assert.equal(analysis.records.length, 6);
  const titles = analysis.discrepancies.map(({ title }) => title.toLowerCase()).join("\n");
  assert.match(titles, /buprenorphine/);
  assert.match(titles, /penicillin|allerg/);
  const high = analysis.discrepancies.filter(({ priority }) => priority === "high");
  assert.ok(high.length >= 3, `expected several high-priority items, got ${high.length}`);
  for (const discrepancy of analysis.discrepancies) {
    assert.ok(discrepancy.id.startsWith("disc-"));
    assert.ok(discrepancy.sources.length > 0, discrepancy.title);
    assert.ok(discrepancy.explanation && discrepancy.whyItMatters && discrepancy.questions.length, discrepancy.title);
  }
  assert.equal(new Set(analysis.discrepancies.map(({ id }) => id)).size, analysis.discrepancies.length);
  const a1c = analysis.labTrends.find(({ lab }) => lab === "hba1c");
  assert.ok(a1c && a1c.results.length >= 2);
  assert.ok(analysis.careGaps.length > 0);
});

test("analysis is stable: the same records give the same discrepancy ids", () => {
  const again = analyzeRecords([...sample].reverse());
  assert.deepEqual(again.discrepancies.map(({ id }) => id).sort(), analysis.discrepancies.map(({ id }) => id).sort());
});

test("the record library validates stored data, replaces by id, and refuses oversized saves", () => {
  const library = addLibraryDocuments(emptyLibrary(patientId), sample)!;
  assert.equal(library.documents.length, 6);
  assert.equal(addLibraryDocuments(library, sample)!.documents.length, 6);
  const reupload = { ...sample[0], id: "upload-0000abcd", source: "upload" as const };
  assert.equal(addLibraryDocuments(library, [reupload])!.documents.length, 6);
  const round = readRecordLibrary(JSON.stringify(library), patientId);
  assert.deepEqual(round, library);
  assert.equal(readRecordLibrary(JSON.stringify(library), "OTHER").documents.length, 0);
  assert.equal(readRecordLibrary("not json", patientId).documents.length, 0);
  const tampered = { ...library, documents: [...library.documents, { id: "x", name: "x", source: "server", addedAt: 1, sections: [] }] };
  assert.equal(readRecordLibrary(JSON.stringify(tampered), patientId).documents.length, 6);
  assert.equal(removeLibraryDocument(library, sample[0].id).documents.length, 5);
  const dated = updateLibraryDocument(library, sample[0].id, { date: "2024-01-02", period: "before" });
  assert.equal(dated.documents[0].date, "2024-01-02");
  assert.equal(updateLibraryDocument(dated, sample[0].id, { date: undefined }).documents[0].date, undefined);
  const huge = { ...sample[0], id: "huge", sections: [{ text: "x".repeat(maxLibraryCharacters) }] };
  assert.equal(addLibraryDocuments(library, [huge]), undefined);
});

test("discrepancy reviews ignore unknown statuses and default to open", () => {
  const raw = JSON.stringify({ version: 1, patientId, reviews: {
    "disc-0123456789abcdef": { status: "resolved-confirmed", note: "Dr. Ortiz confirmed", updatedAt: 1 },
    "disc-fedcba9876543210": { status: "deleted", updatedAt: 1 },
    "not-an-id": { status: "discussed", updatedAt: 1 },
  } });
  const reviews = readDiscrepancyReviews(raw, patientId);
  assert.equal(getDiscrepancyStatus(reviews, "disc-0123456789abcdef"), "resolved-confirmed");
  assert.equal(getDiscrepancyStatus(reviews, "disc-fedcba9876543210"), "open");
  assert.deepEqual(Object.keys(reviews), ["disc-0123456789abcdef"]);
  assert.equal(getDiscrepancyStatus(reviews, "missing"), "open");
});

test("there are only two statuses, and Resolved always carries who confirmed it or a note", () => {
  assert.deepEqual(Object.values(discrepancyStatusLabels), ["Open", "Resolved"]);
  const raw = JSON.stringify({ version: 1, patientId, reviews: {
    "disc-0000000000000001": { status: "resolved-confirmed", updatedAt: 1 },
    "disc-0000000000000002": { status: "resolved-confirmed", note: "   ", updatedAt: 1 },
    "disc-0000000000000003": { status: "awaiting-clarification", note: "Called the clinic", updatedAt: 1 },
    "disc-0000000000000004": { status: "discussed", updatedAt: 1 },
    "disc-0000000000000005": { status: "resolved-confirmed", note: "Pharmacist confirmed 20 mg", updatedAt: 1 },
  } });
  const reviews = readDiscrepancyReviews(raw, patientId);
  assert.equal(getDiscrepancyStatus(reviews, "disc-0000000000000001"), "open", "resolved without a note does not count");
  assert.equal(getDiscrepancyStatus(reviews, "disc-0000000000000002"), "open");
  assert.deepEqual(reviews["disc-0000000000000003"], { status: "open", note: "Called the clinic", updatedAt: 1 }, "older statuses become Open and keep the note");
  assert.equal(getDiscrepancyStatus(reviews, "disc-0000000000000004"), "open");
  assert.equal(getDiscrepancyStatus(reviews, "disc-0000000000000005"), "resolved-confirmed");
});

test("visit questions skip resolved discrepancies and keep the patient's own questions", () => {
  const preparation = { ...emptyVisitPreparation(patientId), custom: [{ id: "mine", text: "Can I get a 90-day supply?" }] };
  const all = buildVisitQuestions(analysis, {}, preparation);
  assert.ok(all.some(({ id }) => id === "mine" || id.endsWith("mine")));
  const first = analysis.discrepancies[0];
  const resolved: DiscrepancyReviews = { [first.id]: { status: "resolved-confirmed", updatedAt: 1 } };
  assert.ok(!buildVisitQuestions(analysis, resolved, preparation).some(({ topic }) => topic === first.title));
  assert.equal(readVisitPreparation(JSON.stringify({ ...preparation, appointment: { date: "tomorrow" } }), patientId).appointment.date, undefined);
});

test("Ask RENEW answers only from records, cites sources, and admits what it cannot find", () => {
  const empty = askRenew("What medications am I taking?", undefined);
  assert.match(empty.lines.join(" "), /no records/i);
  assert.equal(empty.sources.length, 0);

  const medications = askRenew("What medications am I taking?", analysis);
  assert.match(medications.lines.join("\n"), /most recent medication list/);
  assert.ok(medications.sources.length > 0);
  assert.ok(medications.uncertainty.length > 0);

  const allergies = askRenew("Do I have any allergies?", analysis);
  assert.match(allergies.lines.join("\n"), /penicillin/i);
  assert.match(allergies.uncertainty, /disagree/);

  const unknown = askRenew("Any xylophone lessons scheduled?", analysis);
  assert.equal(unknown.sources.length, 0);
  assert.match(unknown.lines.join(" "), /could not find/i);

  for (const question of ["What changed in my records?", "What are my latest lab results?", "When is my next appointment?", "What might be missing from my records?"]) {
    const answer = askRenew(question, analysis);
    assert.ok(answer.lines.length > 0, question);
    assert.ok(answer.uncertainty, question);
  }
});

test("Ask RENEW explains medical terms and abbreviations in plain language", () => {
  const abbreviation = askRenew('What does "HTN" mean?', analysis);
  assert.equal(abbreviation.lines[0], '"HTN" is short for hypertension.');
  assert.equal(abbreviation.lines[1], "Hypertension means high blood pressure.");
  assert.match(abbreviation.lines.at(-1)!, /appears in your records .*"- HTN"/);
  assert.ok(abbreviation.sources.length > 0);
  assert.match(abbreviation.uncertainty, /general definition/);

  assert.equal(askRenew("What is Hypertension?", analysis).lines[0], "Hypertension means high blood pressure.");
  assert.equal(askRenew("what's T2DM", analysis).lines[0], '"T2DM" is short for type 2 diabetes.');
  assert.deepEqual(askRenew("What does BID mean?", analysis).lines, ['"BID" means twice a day.']);
  assert.equal(askRenew("What is Suboxone?", analysis).lines[0], '"Suboxone" is a brand name for buprenorphine-naloxone.');
  assert.match(askRenew("What is lisinopril?", analysis).lines[0], /^Lisinopril is a blood pressure medicine/);

  // Works before any records are added, without claiming anything about the person's records.
  const noRecords = askRenew("What does HTN mean?", undefined);
  assert.equal(noRecords.lines[1], "Hypertension means high blood pressure.");
  assert.equal(noRecords.sources.length, 0);

  // Questions about the person's own values still come from their records.
  assert.match(askRenew("What is my lisinopril dose?", analysis).lines[0], /most recent medication list/);
  assert.match(askRenew("What is my A1c?", analysis).lines[0], /^Hemoglobin A1c: /);

  // Procedures, scans, and screenings.
  assert.match(askRenew("What is a colonoscopy?", analysis).lines[0], /^A colonoscopy is a test .* camera .*colon/);
  assert.match(askRenew("What is a Pap Smear?", analysis).lines[0], /^A Pap smear is a screening test .* cervix/);
  assert.equal(askRenew("What is CABG?", analysis).lines[0], '"CABG" is short for coronary artery bypass graft.');
  const appendectomy = askRenew("What is an appendectomy?", analysis);
  assert.equal(appendectomy.lines[0], "An appendectomy is surgery to remove the appendix.");
  assert.match(appendectomy.lines.at(-1)!, /appears in your records/);

  // Common lab tests and result flags.
  assert.equal(askRenew("What is a CBC?", analysis).lines[0], '"CBC" is short for complete blood count.');
  assert.match(askRenew("What is cholesterol?", analysis).lines[0], /^Cholesterol is a waxy fat in the blood/);
  assert.match(askRenew("What are platelets?", analysis).lines[0], /^Platelets are small blood cells/);
  assert.match(askRenew("What does (H) mean?", analysis).lines[0], /^"\(H\)" means high: the result is above the lab's reference range/);
  assert.equal(askRenew("What does mg mean?", analysis).lines[0], '"mg" is short for milligram.');
  // "Hemoglobin A1c" lines are a different test, so they do not count as hemoglobin.
  assert.equal(askRenew("What is hemoglobin?", analysis).sources.length, 0);
  // A lab the records do not contain is reported as not found.
  assert.equal(askRenew("What is my cholesterol?", analysis).lines[0], "I did not find a cholesterol result in your records.");

  // Medicines, brand names, and drug families.
  assert.match(askRenew("What is metformin?", analysis).lines[0], /^Metformin is a common pill that lowers blood sugar/);
  assert.match(askRenew("What is insulin?", analysis).lines[0], /^Insulin is a hormone that lowers blood sugar/);
  assert.equal(askRenew("What is Ozempic?", analysis).lines[0], '"Ozempic" is a brand name for semaglutide.');
  assert.equal(askRenew("What is a water pill?", analysis).lines[0], '"Water pill" is another name for a diuretic.');
  assert.match(askRenew("What is a statin?", analysis).lines[0], /^A statin is a type of medicine/);
  // Naloxone inside "Buprenorphine-naloxone" is a different medicine, so Narcan does not quote those lines.
  assert.equal(askRenew("What is Narcan?", analysis).sources.length, 0);
  assert.match(askRenew("What is my metformin dose?", analysis).lines[0], /500 mg twice daily/);

  // Vaccines.
  assert.equal(askRenew("What is a flu shot?", analysis).lines[0], "A flu shot is a yearly vaccine that protects against the flu.");
  assert.equal(askRenew("What is Shingrix?", analysis).lines[0], '"Shingrix" is a brand name for a shingles vaccine.');
  const tdap = askRenew("What is Tdap?", analysis);
  assert.match(tdap.lines[1], /^A tetanus, diphtheria, and pertussis vaccine is a vaccine/);
  assert.match(tdap.lines.at(-1)!, /"- Tdap \(2019\)"/);
  assert.match(askRenew("What vaccines have I had?", analysis).lines.join(" "), /Tdap \(2019\)/);

  // Heart.
  assert.equal(askRenew("What is an EKG?", analysis).lines[0], '"EKG" is short for electrocardiogram.');
  assert.match(askRenew("What is a stent?", analysis).lines[0], /^A stent is a small mesh tube/);
  assert.match(askRenew("What is a heart attack?", analysis).lines[1], /^Myocardial infarction is the medical name for a heart attack/);
  assert.match(askRenew("What are palpitations?", analysis).lines[0], /^Palpitations are the feeling/);

  // A word that is not in the dictionary is explained by its ending, without claiming more.
  assert.match(askRenew("What does pericardiectomy mean?", analysis).lines[0], /not in RENEW's medical dictionary yet, but words ending in "-ectomy" mean surgery to remove something/);
  assert.doesNotMatch(askRenew("What is a prognosis?", analysis).lines[0], /words ending/);

  // An unknown word is not guessed at.
  assert.match(askRenew("What does xyzzy mean?", analysis).lines[0], /not in RENEW's medical dictionary/);
});

test("the Health Passport separates confirmed, unresolved, and record-only items and escapes its download", () => {
  const sections = buildPassportSections(analysis, {});
  const entries = sections.flatMap(({ entries: list }) => list);
  assert.ok(entries.some(({ verification }) => verification === "unresolved"));
  assert.ok(!entries.some(({ verification }) => verification === "confirmed"));

  const reviews = Object.fromEntries(analysis.discrepancies.map(({ id }) => [id, { status: "resolved-confirmed" as const, updatedAt: 1 }]));
  const confirmed = buildPassportSections(analysis, reviews).flatMap(({ entries: list }) => list);
  assert.ok(confirmed.some(({ verification }) => verification === "confirmed"));
  assert.ok(!confirmed.some(({ verification }) => verification === "unresolved"));

  const html = buildPassportHtml("<script>alert(1)</script>", sections, [{ title: "Conditions", items: ["Asthma & <b>"] }], "December 10, 2026");
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Asthma &amp; &lt;b&gt;/);
  assert.match(html, /not clinically validated/);
});

test("the Health Passport carries the next visit: appointment, the questions chosen in Visit Prep, and answers", async () => {
  const { buildNextVisit, hasNextVisit } = await import("../visit-prep/visit-prep-data.ts");
  const preparation = { ...emptyVisitPreparation(patientId), appointment: { date: "2026-12-20", provider: "Dr. Ortiz, Eastside Clinic", reason: "New patient visit" } };
  const all = buildVisitQuestions(analysis, {}, preparation);
  const [first, second] = all;
  const chosen = { ...preparation, skipped: [second.id], answers: { [first.id]: "  Take 10 mg.  " }, custom: [{ id: "custom-1", text: "Can I get refills sent to my pharmacy?" }] };
  const visit = buildNextVisit(buildVisitQuestions(analysis, {}, chosen), chosen);
  assert.ok(hasNextVisit(visit));
  assert.ok(!visit.questions.some(({ id }) => id === second.id), "a question taken off the list is not on the Passport");
  assert.equal(visit.questions.find(({ id }) => id === first.id)?.answer, "Take 10 mg.");
  assert.ok(visit.questions.some(({ source, text }) => source === "you" && text.startsWith("Can I get refills")));
  assert.equal(hasNextVisit(buildNextVisit([], emptyVisitPreparation(patientId))), false);
  const html = buildPassportHtml("Jonah Ellis", buildPassportSections(analysis, {}), [], "December 16, 2026", visit);
  assert.match(html, /<h2>My next visit<\/h2>/);
  assert.match(html, /Dec 20, 2026 · Dr\. Ortiz, Eastside Clinic · New patient visit/);
  assert.match(html, /<strong>Answer:<\/strong> Take 10 mg\./);
  assert.doesNotMatch(buildPassportHtml("", [], [], "today"), /My next visit/);
});
