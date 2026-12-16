import assert from "node:assert/strict";
import test from "node:test";
import { extractMedicalInformation } from "./extract-medical-information.ts";
import { buildHealthTimeline, extractDocumentDate, parseDate } from "./health-timeline.ts";

function document(id: string, name: string, text: string, date?: string) {
  const sections = [{ text, pageNumber: 1, method: "Selectable text" as const }];
  return { id, name, items: extractMedicalInformation(id, sections), sections, date };
}

const intake = document("intake", "Correctional intake", `Date of service: January 8, 2024

Past Medical History:
- Opioid use disorder
- Hypertension
Current Medications:
- Buprenorphine-naloxone 8 mg/2 mg once daily
Drug Allergies:
- Penicillin (hives)`);

const visit = document("visit", "Chronic care visit", `Date of service: 08/22/2024

Diagnoses:
- Hypertension
- Opioid use disorder
Current Medications:
- Buprenorphine-naloxone 8 mg/2 mg once daily
- Lisinopril 20 mg once daily`);

const labs = document("labs", "Lab report", `Collection date: 2025-02-05

Laboratory Results:
- Hemoglobin A1c 9.2% (H)`);

const clinic = document("clinic", "Clinic intake", `Visit date: June 20, 2025

PMH:
- HTN
Meds:
- Lisinopril 10 mg once daily
Allergies: No Known Allergies`);

test("reads labeled document dates in common formats", () => {
  assert.equal(parseDate("June 20, 2025"), "2025-06-20");
  assert.equal(parseDate("Sept 3 2024"), "2024-09-03");
  assert.equal(parseDate("08/22/2024"), "2024-08-22");
  assert.equal(parseDate("2025-02-30"), undefined);
  assert.deepEqual(extractDocumentDate(clinic.sections), { date: "2025-06-20", sourceText: "Visit date: June 20, 2025" });
  assert.equal(extractDocumentDate([{ text: "No dates here" }]), undefined);
});

test("orders records by date and reports changes without assuming anything stopped", () => {
  const timeline = buildHealthTimeline([clinic, labs, visit, intake]);
  assert.deepEqual(timeline.map(({ documentId }) => documentId), ["intake", "visit", "labs", "clinic"]);

  const events = Object.fromEntries(timeline.map(({ documentId, events }) => [documentId, events.map(({ text }) => text)]));
  assert.ok(events.visit.includes("Lisinopril 20 mg daily first listed"));
  assert.deepEqual(events.labs, ["Hemoglobin A1c 9.2% (high; typical below 5.7%)"]);
  assert.ok(events.clinic.includes("Lisinopril changed from 20 mg daily to 10 mg daily (previously in Chronic care visit)"));
  assert.ok(events.clinic.some((text) => text.startsWith("Buprenorphine-naloxone not listed") && text.includes("does not mean stopped")));
  assert.ok(events.clinic.some((text) => text.startsWith("Opioid use disorder not listed") && text.includes("does not mean resolved")));
  assert.ok(events.clinic.some((text) => text.includes("No Known Allergies") && text.includes("Penicillin allergy")));
  // HTN matches the earlier "Hypertension" and is not reported as new.
  assert.ok(!events.clinic.some((text) => text.startsWith("Hypertension")));
});

test("a date entered by the patient overrides the document date and undated records go last", () => {
  const undated = document("undated", "Undated note", "Medications:\n- Metformin 500 mg twice daily");
  const timeline = buildHealthTimeline([undated, { ...clinic, date: "2023-01-01" }, intake]);
  assert.deepEqual(timeline.map(({ documentId }) => documentId), ["clinic", "intake", "undated"]);
  assert.equal(timeline[0].dateBasis, "entered by you");
  assert.equal(timeline[1].dateBasis, "read from the document");
  assert.equal(timeline[2].date, undefined);
});

test("a date after today is not used as the record date, so the patient is asked for it", () => {
  const today = "2026-12-16";
  assert.equal(extractDocumentDate([{ text: "Visit date: January 5, 2027\nNotes" }], today), undefined);
  assert.deepEqual(extractDocumentDate([{ text: "Date: March 1, 2027\nDate of service: August 22, 2024" }], today),
    { date: "2024-08-22", sourceText: "Date of service: August 22, 2024" }, "a later line with a past date is still found");
  assert.equal(extractDocumentDate([{ text: "Visit date: December 16, 2026" }], today)?.date, "2026-12-16", "today itself is fine");
});
