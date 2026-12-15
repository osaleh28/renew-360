import assert from "node:assert/strict";
import test from "node:test";
import { sampleLibraryDocuments } from "../../app/records/record-library.ts";
import { buildVisitQuestions, emptyVisitPreparation } from "../../app/visit-prep/visit-prep-data.ts";
import { analyzeRecords } from "./record-analysis.ts";
import { checkYourList, withYourList, yourListDocumentId, type EnteredHealthInformation } from "./your-list-check.ts";

// Jonah's fictional records: the most recent list (Community Clinic Intake Note) has lisinopril 10 mg daily,
// metformin, losartan, hypertension and type 2 diabetes, and says No Known Allergies. Earlier records list
// buprenorphine-naloxone, opioid use disorder, and a penicillin allergy.
const analysis = analyzeRecords(sampleLibraryDocuments(1000));
const empty: EnteredHealthInformation = { medications: [], conditions: [], allergies: [] };
const titles = (entered: EnteredHealthInformation) => checkYourList(analysis, entered).discrepancies.map(({ title }) => title);

test("a dose on your list that differs from your most recent record is a discrepancy, with both sides as sources", () => {
  const check = checkYourList(analysis, { ...empty, medications: [{ name: "Lisinopril", strength: "20mg", frequency: "daily" }], conditions: ["Hypertension"] });
  assert.deepEqual(check.medications, ["differs"]);
  assert.deepEqual(check.conditions, ["matches"]);
  const dose = check.discrepancies.find(({ title }) => title.startsWith("Lisinopril:"));
  assert.ok(dose);
  assert.equal(dose.title, "Lisinopril: your list says 20 mg daily, your records say 10 mg daily");
  assert.equal(dose.type, "your-list");
  assert.equal(dose.category, "medications");
  assert.deepEqual(dose.sources.map(({ documentId }) => documentId === yourListDocumentId), [true, false]);
  assert.match(dose.questions[0], /Which dose of Lisinopril should I take now: 20 mg daily or 10 mg daily\?/);
});

test("the same dose, written differently, matches", () => {
  const check = checkYourList(analysis, { ...empty, medications: [{ name: "lisinopril 10mg once daily" }] });
  assert.deepEqual(check.medications, ["matches"]);
  assert.ok(!check.discrepancies.some(({ title }) => title.startsWith("Lisinopril")));
});

test("records missing from your list, and your list missing from records, are both listed", () => {
  const found = titles({ ...empty, medications: [{ name: "Lisinopril", strength: "10 mg" }, { name: "Atorvastatin", strength: "20 mg" }], conditions: ["Hypertension", "Asthma"] });
  assert.ok(found.includes("Metformin is in your records but not on your list"));
  assert.ok(found.includes("Losartan is in your records but not on your list"));
  assert.ok(found.includes("Atorvastatin is on your list but not in your records"));
  assert.ok(found.includes("Type 2 diabetes is in your records but not on your list"));
  assert.ok(found.includes("Asthma is on your list but not in your records"));
  assert.ok(!found.some((title) => /Buprenorphine/.test(title)), "earlier medications are not expected on today's list");
});

test("an earlier medication you still list is flagged as missing from your most recent record, as high priority", () => {
  const check = checkYourList(analysis, { ...empty, medications: [{ name: "Suboxone", strength: "8 mg/2 mg", frequency: "daily" }] });
  assert.deepEqual(check.medications, ["differs"]);
  const item = check.discrepancies.find(({ title }) => title.startsWith("Buprenorphine-naloxone"));
  assert.equal(item?.title, "Buprenorphine-naloxone is on your list but not in your most recent record");
  assert.equal(item?.priority, "high");
});

test("allergies: your penicillin allergy matches; None conflicts with the penicillin allergy in your records", () => {
  assert.deepEqual(checkYourList(analysis, { ...empty, allergies: [{ allergen: "Penicillin", reaction: "Hives" }] }).allergies, ["matches"]);
  const none = checkYourList(analysis, { ...empty, allergiesStatus: "none" }).discrepancies;
  assert.equal(none.length, 1);
  assert.equal(none[0].title, "Penicillin (hives) allergy is in your records, but your list says no allergies");
  assert.equal(none[0].priority, "high");
  const sulfa = checkYourList(analysis, { ...empty, allergies: [{ allergen: "Sulfa" }] });
  assert.deepEqual(sulfa.allergies, ["not-in-records"]);
  assert.ok(sulfa.discrepancies.some(({ title }) => title === "Sulfa allergy is on your list but not in your records"));
});

test("nothing is compared until something is entered, and Not sure / Unknown never counts as missing", () => {
  assert.deepEqual(titles(empty), []);
  assert.deepEqual(titles({ ...empty, medicationsStatus: "unknown", conditionsStatus: "unknown", allergiesStatus: "unknown" }), []);
  const noMeds = titles({ ...empty, medicationsStatus: "none" });
  assert.ok(noMeds.includes("Lisinopril is in your records, but your list says no medications"));
});

test("withYourList adds the differences to the analysis, ordered by priority, with stable ids", () => {
  const entered = { ...empty, medications: [{ name: "Lisinopril", strength: "20 mg" }] };
  const merged = withYourList(analysis, entered);
  assert.equal(merged.discrepancies.length, analysis.discrepancies.length + checkYourList(analysis, entered).discrepancies.length);
  const rank = { high: 0, medium: 1, routine: 2 };
  assert.ok(merged.discrepancies.every((item, index, all) => !index || rank[all[index - 1].priority] <= rank[item.priority]));
  assert.equal(new Set(merged.discrepancies.map(({ id }) => id)).size, merged.discrepancies.length);
  assert.deepEqual(withYourList(analysis, entered).discrepancies.map(({ id }) => id), merged.discrepancies.map(({ id }) => id));
  assert.equal(withYourList(analysis, empty), analysis);
});

test("Visit Prep asks a question once, even when your list and your records both raise it", () => {
  const merged = withYourList(analysis, { ...empty, medications: [{ name: "Lisinopril", strength: "20 mg", frequency: "daily" }] });
  const questions = buildVisitQuestions(merged, {}, emptyVisitPreparation("DEMO-001")).map(({ text }) => text.toLowerCase());
  assert.equal(new Set(questions).size, questions.length);
  assert.ok(questions.some((text) => text.includes("which dose of lisinopril")));
});
