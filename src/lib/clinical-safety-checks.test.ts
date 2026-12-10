import assert from "node:assert/strict";
import test from "node:test";
import { conditionKey, medicationKey } from "./clinical-concepts.ts";
import { runSafetyChecks } from "./clinical-safety-checks.ts";
import { compareMedicalDocuments } from "./compare-medical-documents.ts";
import { extractMedicalInformation } from "./extract-medical-information.ts";
import { extractLabResults } from "./lab-results.ts";

const releaseText = `Facility Release Health Summary
Release date: June 12, 2025

Past Medical History:
- Opioid use disorder
- Hypertension
- Type 2 diabetes
Discharge Medications:
- Buprenorphine-naloxone 8 mg/2 mg once daily
- Lisinopril 20 mg once daily
- Metformin 500 mg twice daily
Drug Allergies:
- Penicillin (hives)
Laboratory Results:
- Hemoglobin A1c 9.2% (H)
- Creatinine 1.6 mg/dL (H)
Follow-up Instructions:
- Primary care visit within 7 days`;

const clinicText = `Community Clinic Intake Note
Visit date: June 20, 2025

PMH:
- HTN
- T2DM
Meds:
- Lisinopril 10 mg once daily
- Losartan 50 mg once daily
- Metformin 500 mg twice daily
Allergies: No Known Allergies
Follow-up: Primary care visit in 30 days.`;

function document(id: string, name: string, text: string) {
  const sections = [{ text, pageNumber: 1, method: "Selectable text" as const }];
  return { id, name, items: extractMedicalInformation(id, sections), sections };
}

const release = document("release", "Release summary", releaseText);
const clinic = document("clinic", "Clinic intake", clinicText);

test("matches clinical synonyms and brand names as one concept", () => {
  assert.equal(conditionKey("HTN"), conditionKey("Hypertension"));
  assert.equal(conditionKey("high blood pressure"), "hypertension");
  assert.equal(conditionKey("T2DM"), conditionKey("Type 2 diabetes"));
  assert.equal(conditionKey("Hypertension, controlled"), "hypertension");
  assert.equal(medicationKey("Zestril"), "lisinopril");
  assert.equal(medicationKey("Suboxone"), medicationKey("buprenorphine-naloxone"));
  assert.notEqual(conditionKey("Asthma"), conditionKey("COPD"));
});

test("comparison does not flag HTN versus Hypertension, and reports the match", () => {
  const result = compareMedicalDocuments(release, clinic);
  const conditionFindings = result.findings.filter(({ category }) => category === "conditions");
  const flagged = conditionFindings.flatMap(({ document1, document2 }) => [...document1.items, ...document2.items].map(({ text }) => text));
  assert.deepEqual(flagged, ["Opioid use disorder"]);
  assert.deepEqual(result.matchedConcepts.map(({ concept }) => concept).sort(), ["Hypertension", "Type 2 diabetes"]);
});

test("reads lab results and blood pressure with their range status", () => {
  const labs = extractLabResults("release", [{ text: releaseText + "\nBP 148/94\nGoal A1c 7%\nRecheck creatinine 1.2 in 3 months", pageNumber: 1 }]);
  assert.deepEqual(labs.map(({ lab, value, status }) => [lab, value, status]), [
    ["hba1c", "9.2%", "high"],
    ["creatinine", "1.6 mg/dL", "high"],
    ["blood-pressure", "148/94 mmHg", "high"],
  ]);
  const [inRange] = extractLabResults("x", [{ text: "Potassium 4.4 mmol/L" }]);
  assert.equal(inRange.status, "in-range");
});

test("flags ACE inhibitor with ARB, results not carried forward, and care gaps", () => {
  const { checks, rules } = runSafetyChecks(release, clinic);
  const byRule = (id: string) => checks.filter(({ ruleId }) => ruleId === id);

  const aceArb = byRule("DUP-ACE-ARB");
  assert.equal(aceArb.length, 1);
  assert.equal(aceArb[0].priority, "high");
  assert.deepEqual(aceArb[0].evidence.map(({ documentId }) => documentId), ["clinic", "clinic"]);

  assert.deepEqual(byRule("LAB-CARRY").map(({ title }) => title), [
    "Hemoglobin A1c high in one record, not mentioned in the other",
    "Creatinine high in one record, not mentioned in the other",
  ]);

  const status = Object.fromEntries(rules.map(({ ruleId, status }) => [ruleId, status]));
  assert.equal(status["GAP-OUD-MEDICATION"], "found");
  assert.equal(status["GAP-OUD-HANDOFF"], "gap");
  assert.equal(status["GAP-DM-A1C"], "found");
  assert.equal(status["GAP-HTN-BP"], "gap");
  assert.equal(status["GAP-WARFARIN-INR"], "not-applicable");
  assert.equal(checks[0].priority, "high");
});

test("does not flag duplicates across different classes or exempt insulin combinations", () => {
  const sections = [{ text: "Medications:\n- Insulin glargine 20 units nightly\n- Insulin lispro 5 units three times daily\n- Metformin 500 mg twice daily", pageNumber: 1, method: "Selectable text" as const }];
  const single = { id: "a", name: "A", items: extractMedicalInformation("a", sections), sections };
  const empty = { id: "b", name: "B", items: [], sections: [] };
  assert.equal(runSafetyChecks(single, empty).checks.filter(({ kind }) => kind === "duplicate-therapy").length, 0);
});
