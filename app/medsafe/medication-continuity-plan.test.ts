import assert from "node:assert/strict";
import test from "node:test";
import { medicationStorageKey } from "../components/medication-storage.ts";
import { getMedicationContinuityPlan } from "./medication-continuity-plan.ts";
import { medicationIssuesStorageKey, type MedicationIssuesSnapshot } from "./medication-issues.ts";
import { medicationSupplyStorageKey } from "./medication-supply.ts";
import { medicationVerificationStorageKey } from "./medication-verification.ts";

const patient = { patientId: "DEMO-001" };
const profileKey = medicationStorageKey(patient.patientId);
const supplyKey = medicationSupplyStorageKey(patient.patientId, "medication-one");
const issuesKey = medicationIssuesStorageKey(patient.patientId);
const lowMessage = "Your reported medication supply may run low soon. Contact your pharmacy or healthcare professional to plan ahead.";
const zeroMessage = "Your reported supply does not cover one full day at the entered usage rate. Contact your pharmacy or healthcare professional promptly for guidance.";
const discrepancyMessage = "Your medical records contain different medication information. Ask a pharmacist or healthcare professional to review the documented instructions.";

function source(documentId: string, text: string, pageNumber: number) {
  return {
    documentId,
    values: [{ text, pageNumber }],
    citations: [{ sourceText: text, pageNumber, method: "PDF text" as const }],
    needsSourceReview: false,
  };
}

const snapshot: MedicationIssuesSnapshot = {
  version: 1, patientId: patient.patientId, comparisonId: "comparison-one", completedAt: 1000,
  documents: [{ id: "first", name: "Fictional record A" }, { id: "second", name: "Fictional record B" }],
  issues: [{
    category: "medications", medicationName: "Fictional medicine", requiresHumanVerification: true,
    sources: [source("first", "Fictional medicine 5 mg daily", 2), source("second", "Fictional medicine 10 mg daily", 7)],
  }],
};

function setup() {
  const storage = new Map([[profileKey, JSON.stringify([{ id: "medication-one", name: "Fictional medicine" }])]]);
  const plan = (current = patient) => getMedicationContinuityPlan(current, (key) => storage.get(key) ?? null);
  const saveSupply = (quantity: string, dailyUse: string) => storage.set(supplyKey, JSON.stringify({ quantity, dailyUse }));
  return { storage, plan, saveSupply };
}

test("creates low-supply actions at one through seven full days using the existing warning text", () => {
  const { plan, saveSupply } = setup();
  for (const quantity of ["2", "10", "14"]) {
    saveSupply(quantity, "2");
    const [action] = plan();
    assert.equal(plan().length, 1);
    assert.equal(action.medicationName, "Fictional medicine");
    assert.equal(action.concern, "Supply running low");
    assert.equal(action.nextStep, lowMessage);
    assert.equal(action.source, "patient-reported-supply");
  }
});

test("updates the saved action when zero full days are available, including a partial-day supply", () => {
  const { plan, saveSupply } = setup();
  saveSupply("14", "2");
  const original = plan()[0];
  for (const quantity of ["1", "0"]) {
    saveSupply(quantity, "2");
    const [action] = plan();
    assert.equal(action.id, original.id);
    assert.equal(action.concern, "Supply may be exhausted");
    assert.equal(action.nextStep, zeroMessage);
  }
});

test("adds no interruption action above seven days or when supply is unknown", () => {
  const { plan, saveSupply, storage } = setup();
  for (const [quantity, dailyUse] of [["16", "2"], ["0", ""], ["14", "0"], ["", "2"]]) {
    saveSupply(quantity, dailyUse);
    assert.deepEqual(plan(), []);
  }
  storage.delete(supplyKey);
  assert.deepEqual(plan(), []);
});

test("keeps supply concerns separate from an unverified medical-record discrepancy for the same medication", () => {
  const { plan, saveSupply, storage } = setup();
  saveSupply("14", "2");
  storage.set(issuesKey, JSON.stringify(snapshot));
  storage.set(medicationVerificationStorageKey(patient.patientId, "medication-one"),
    '{"completed":["name-strength","dose-frequency","continuation","contact"]}');
  const before = [...storage];

  const [supply, records] = plan();
  assert.equal(plan().length, 2);
  assert.equal(supply.medicationName, records.medicationName);
  assert.equal(supply.source, "patient-reported-supply");
  assert.equal(records.source, "medical-record-discrepancy");
  assert.equal(records.concern, "Medication information differs");
  assert.equal(records.nextStep, discrepancyMessage);
  assert.deepEqual([...storage], before);
});

test("does not infer a name or add an active medication for a record-only issue", () => {
  const { plan, storage } = setup();
  storage.delete(profileKey);
  storage.set(issuesKey, JSON.stringify({ ...snapshot, issues: [{ ...snapshot.issues[0], medicationName: undefined }] }));
  assert.equal(plan().length, 1);
  assert.equal(plan()[0].medicationName, undefined);
  assert.equal(plan()[0].source, "medical-record-discrepancy");
  assert.equal(storage.has(profileKey), false);
});

test("deduplicates repeated medication IDs and repeated source differences while preserving distinct differences", () => {
  const { plan, saveSupply, storage } = setup();
  saveSupply("14", "2");
  storage.set(profileKey, JSON.stringify([
    { id: "medication-one", name: "Fictional medicine" },
    { id: "medication-one", name: "Fictional medicine" },
  ]));
  const [issue] = snapshot.issues;
  const repeated = {
    ...issue,
    medicationName: undefined,
    sources: [source("first", "Fictional medicine  5 mg daily", 3), source("second", "Fictional medicine 10 mg daily", 8)],
  };
  const distinct = { ...issue, sources: [issue.sources[0], source("second", "Fictional medicine 20 mg daily", 7)] };
  storage.set(issuesKey, JSON.stringify({ ...snapshot, issues: [repeated, issue, distinct, issue] }));

  const actions = plan();
  assert.equal(actions.filter(({ source }) => source === "patient-reported-supply").length, 1);
  assert.equal(actions.filter(({ source }) => source === "medical-record-discrepancy").length, 2);
  assert.ok(actions.every(({ medicationName }) => medicationName === "Fictional medicine"));
});

test("keeps supply and saved record actions scoped to the selected patient", () => {
  const { plan, saveSupply, storage } = setup();
  saveSupply("14", "2");
  storage.set(issuesKey, JSON.stringify(snapshot));
  const otherPatient = { patientId: "DEMO-002" };
  storage.set(medicationStorageKey(otherPatient.patientId), '[{"id":"medication-one","name":"Another fictional medicine"}]');
  storage.set(medicationIssuesStorageKey(otherPatient.patientId), JSON.stringify(snapshot));

  assert.deepEqual(plan(otherPatient), []);
  assert.equal(plan().length, 2);
});

test("replaces or removes record actions when the latest saved comparison changes", () => {
  const { plan, saveSupply, storage } = setup();
  saveSupply("14", "2");
  storage.set(issuesKey, JSON.stringify(snapshot));
  assert.equal(plan()[1].medicationName, "Fictional medicine");

  const [issue] = snapshot.issues;
  const latest = { ...snapshot, comparisonId: "comparison-two", completedAt: 2000,
    issues: [{ ...issue, medicationName: "Other fictional medicine" }] };
  storage.set(issuesKey, JSON.stringify(latest));
  assert.equal(plan()[1].medicationName, "Other fictional medicine");
  storage.set(issuesKey, JSON.stringify({ ...latest, issues: [] }));
  assert.deepEqual(plan().map(({ source }) => source), ["patient-reported-supply"]);
  storage.delete(issuesKey);
  assert.deepEqual(plan().map(({ source }) => source), ["patient-reported-supply"]);
});

test("ignores malformed saved state and orphaned supply entries without networking", (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected request"); });
  const { plan, storage } = setup();
  storage.set(supplyKey, '{"quantity":"0","dailyUse":"NaN"}');
  storage.set(issuesKey, '{"issues":[{"category":"medications"}]}');
  assert.deepEqual(plan(), []);
  storage.set(supplyKey, '{"quantity":"0","dailyUse":"2"}');
  storage.set(profileKey, "{");
  assert.deepEqual(plan(), []);
  assert.equal(fetch.mock.callCount(), 0);
});
