import assert from "node:assert/strict";
import test from "node:test";
import { getMedications, medicationStorageKey } from "../components/medication-storage.ts";
import { medicationSupplyStorageKey } from "./medication-supply.ts";
import {
  medicationVerificationStorageKey, medicationVerificationTasks, readMedicationVerification,
  removeMedicationVerification, updateMedicationVerification,
} from "./medication-verification.ts";

test("starts with all four checklist items unchecked", () => {
  assert.equal(medicationVerificationTasks.length, 4);
  assert.deepEqual(readMedicationVerification(null), []);
});

test("checks and unchecks individual tasks and derives progress from unique completed tasks", () => {
  const first = updateMedicationVerification(null, "dose-frequency", true);
  assert.deepEqual(first.completed, ["dose-frequency"]);
  const second = updateMedicationVerification(JSON.stringify(first), "contact", true);
  assert.deepEqual(second.completed, ["dose-frequency", "contact"]);
  assert.equal(second.completed.length, 2);
  assert.deepEqual(updateMedicationVerification(JSON.stringify(second), "contact", true), second);
  assert.deepEqual(updateMedicationVerification(JSON.stringify(second), "dose-frequency", false), { completed: ["contact"] });
});

test("stores progress for the same medication upon reload and isolates patient and medication IDs", () => {
  const saved = updateMedicationVerification(null, "continuation", true);
  const key = medicationVerificationStorageKey("patient-a", "med-1");
  const storage = new Map([[key, JSON.stringify(saved)]]);
  const read = (patient: string, medication: string) =>
    readMedicationVerification(storage.get(medicationVerificationStorageKey(patient, medication)) ?? null);

  assert.deepEqual(read("patient-a", "med-1"), ["continuation"]);
  assert.deepEqual(read("patient-a", "med-2"), []);
  assert.deepEqual(read("patient-b", "med-1"), []);
  assert.notEqual(medicationVerificationStorageKey("a:b", "c"), medicationVerificationStorageKey("a", "b:c"));
});

test("keeps progress attached to medication IDs when names and list order change", () => {
  const patientId = "patient-a";
  const storage = new Map([
    [medicationVerificationStorageKey(patientId, "one"), '{"completed":["contact"]}'],
    [medicationVerificationStorageKey(patientId, "two"), '{"completed":["name-strength","dose-frequency"]}'],
  ]);
  const completedCounts = (snapshot: string) => getMedications(snapshot, []).map(({ id }) =>
    readMedicationVerification(storage.get(medicationVerificationStorageKey(patientId, id)) ?? null).length);

  assert.deepEqual(completedCounts('[{"id":"one","name":"First"},{"id":"two","name":"Second"}]'), [1, 2]);
  assert.deepEqual(completedCounts('[{"id":"two","name":"Renamed"},{"id":"one","name":"First"}]'), [2, 1]);
});

test("ignores malformed data, duplicates and unknown task IDs", () => {
  for (const snapshot of ["broken JSON", "null", "[]", "true", '{"completed":"contact"}', '{"completed":{"contact":true}}']) {
    assert.deepEqual(readMedicationVerification(snapshot), []);
  }
  assert.deepEqual(readMedicationVerification('{"completed":["unknown",0,"contact","contact",null,"name-strength"]}'),
    ["name-strength", "contact"]);
});

test("removing a medication clears only its own checklist progress", () => {
  const patient = "patient-a";
  const deleted = medicationVerificationStorageKey(patient, "deleted");
  const anotherMedication = medicationVerificationStorageKey(patient, "remaining");
  const anotherPatient = medicationVerificationStorageKey("patient-b", "deleted");
  const profile = medicationStorageKey(patient);
  const supply = medicationSupplyStorageKey(patient, "deleted");
  const storage = new Map([
    [deleted, '{"completed":["contact"]}'],
    [anotherMedication, '{"completed":["name-strength"]}'],
    [anotherPatient, '{"completed":["dose-frequency"]}'],
    [profile, '[{"id":"remaining","name":"Remaining fictional medication"}]'],
    [supply, '{"quantity":"14","dailyUse":"2"}'],
  ]);
  const before = new Map(storage);
  removeMedicationVerification({ removeItem(key) { storage.delete(key); } }, patient, "deleted");

  before.delete(deleted);
  assert.deepEqual(storage, before);
  assert.deepEqual(readMedicationVerification(storage.get(deleted) ?? null), []);
  assert.deepEqual(readMedicationVerification(storage.get(medicationVerificationStorageKey(patient, "replacement")) ?? null), []);
});
