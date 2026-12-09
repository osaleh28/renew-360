import assert from "node:assert/strict";
import test from "node:test";
import { getMedications, medicationStorageKey } from "../components/medication-storage.ts";
import { calculateMedicationSupply, medicationSupplyStorageKey, readSupplyInputs } from "./medication-supply.ts";
import { getMedicationSupplyStatus } from "./medication-supply-status.ts";

test("calculates full days and rounds partial days down", () => {
  for (const [quantity, dailyUse, days] of [["14", "2", 7], ["10", "3", 3], ["1", "2", 0]] as const) {
    assert.deepEqual(calculateMedicationSupply({ quantity, dailyUse }), {
      fullDays: BigInt(days), invalidQuantity: false, invalidDailyUse: false,
    });
  }
});

test("zero remaining gives zero full days with valid reported daily use", () => {
  assert.equal(calculateMedicationSupply({ quantity: "0", dailyUse: "2" }).fullDays, BigInt(0));
});

test("supports decimal daily use without crossing a whole-day boundary due to binary rounding", () => {
  for (const [quantity, dailyUse, days] of [["14", "0.5", 28], ["3", ".5", 6], ["7", "0.14", 50]] as const) {
    assert.equal(calculateMedicationSupply({ quantity, dailyUse }).fullDays, BigInt(days));
  }
});

test("rejects negative, nonfinite, malformed and fractional quantity inputs", () => {
  for (const quantity of ["-1", "1.5", "Infinity", "NaN", "1e3", "many", "9007199254740992"]) {
    const result = calculateMedicationSupply({ quantity, dailyUse: "2" });
    assert.equal(result.invalidQuantity, true, quantity);
    assert.equal(result.fullDays, undefined);
  }
});

test("rejects zero, negative, nonfinite and malformed daily use", () => {
  for (const dailyUse of ["0", "0.00", "-0.5", "Infinity", "NaN", "0.5.1", "1/2", "1e-1", "."]) {
    const result = calculateMedicationSupply({ quantity: "14", dailyUse });
    assert.equal(result.invalidDailyUse, true, dailyUse);
    assert.equal(result.fullDays, undefined);
  }
});

test("never calculates with a missing input and can restore a partial entry", () => {
  for (const inputs of [{ quantity: "14", dailyUse: "" }, { quantity: " ", dailyUse: "2" }, { quantity: "", dailyUse: "" }]) {
    assert.deepEqual(calculateMedicationSupply(inputs), {
      fullDays: undefined, invalidQuantity: false, invalidDailyUse: false,
    });
  }
  assert.deepEqual(readSupplyInputs('{"quantity":"14","dailyUse":""}'), { quantity: "14", dailyUse: "" });
});

test("stores supply separately for each medication and patient", () => {
  const profileKey = medicationStorageKey("patient-a");
  const profile = JSON.stringify([{ id: "med-1", name: "Fictional tablet", frequency: "Reported weekly" }]);
  const storage = new Map([
    [profileKey, profile],
    [medicationSupplyStorageKey("patient-a", "med-1"), JSON.stringify({ quantity: "14", dailyUse: "2" })],
    [medicationSupplyStorageKey("patient-a", "med-2"), JSON.stringify({ quantity: "0", dailyUse: ".5" })],
    [medicationSupplyStorageKey("patient-b", "med-1"), JSON.stringify({ quantity: "28", dailyUse: "1" })],
  ]);
  const read = (patient: string, medication: string) => readSupplyInputs(storage.get(medicationSupplyStorageKey(patient, medication)) ?? null);
  assert.deepEqual(read("patient-a", "med-1"), { quantity: "14", dailyUse: "2" });
  assert.deepEqual(read("patient-a", "med-2"), { quantity: "0", dailyUse: ".5" });
  assert.deepEqual(read("patient-b", "med-1"), { quantity: "28", dailyUse: "1" });
  assert.deepEqual(read("patient-b", "med-2"), { quantity: "", dailyUse: "" });
  assert.equal(storage.get(profileKey), profile);
  assert.notEqual(medicationSupplyStorageKey("a:b", "c"), medicationSupplyStorageKey("a", "b:c"));
});

test("ignores malformed storage and keeps individually valid fields", () => {
  for (const snapshot of [null, "invalid JSON", "true", "null", "[]", '{"quantity":false,"dailyUse":"Infinity"}']) {
    assert.deepEqual(readSupplyInputs(snapshot), { quantity: "", dailyUse: "" });
  }
  const partial = readSupplyInputs('{"quantity":"8","dailyUse":"-10"}');
  assert.deepEqual(partial, { quantity: "8", dailyUse: "" });
  assert.equal(calculateMedicationSupply(partial).fullDays, undefined);
});

test("keeps saved inputs with a renamed or reordered ID without attaching them to a replacement medication", () => {
  const patient = "patient-a";
  const storage = new Map([
    [medicationSupplyStorageKey(patient, "one"), '{"quantity":"14","dailyUse":"2"}'],
    [medicationSupplyStorageKey(patient, "two"), '{"quantity":"10","dailyUse":"3"}'],
  ]);
  const readDays = (snapshot: string) => getMedications(snapshot, []).map(({ id }) =>
    calculateMedicationSupply(readSupplyInputs(storage.get(medicationSupplyStorageKey(patient, id)) ?? null)).fullDays);

  assert.deepEqual(readDays('[{"id":"two","name":"Renamed medicine"},{"id":"one","name":"Fictional tablet"}]'),
    [BigInt(3), BigInt(7)]);
  assert.deepEqual(readDays('[{"id":"replacement","name":"Fictional tablet"},{"id":"two","name":"Renamed medicine"}]'),
    [undefined, BigInt(3)]);
  assert.deepEqual(readDays("[]"), []);
});

function supplyStatus(quantity: string, dailyUse: string) {
  return getMedicationSupplyStatus(calculateMedicationSupply({ quantity, dailyUse }).fullDays);
}

test("uses the planning status above seven days and low status at seven and one days", () => {
  assert.equal(supplyStatus("16", "2").label, "Supply planning");
  assert.equal(supplyStatus("14", "2").label, "Supply running low");
  assert.equal(supplyStatus("2", "2").label, "Supply running low");
  assert.equal(supplyStatus("16", "2").message,
    "Your reported supply is above the 7-day planning threshold. Continue arranging medication access as needed.");
  assert.equal(supplyStatus("14", "2").message,
    "Your reported medication supply may run low soon. Contact your pharmacy or healthcare professional to plan ahead.");
});

test("zero and partial-day supplies both show a possible exhaustion warning", () => {
  for (const quantity of ["0", "1"]) {
    const status = supplyStatus(quantity, "2");
    assert.equal(status.label, "Supply may be exhausted");
    assert.equal(status.message,
      "Your reported supply does not cover one full day at the entered usage rate. Contact your pharmacy or healthcare professional promptly for guidance.");
  }
});

test("missing or invalid inputs, even with a reported zero quantity, give unknown status", () => {
  for (const [quantity, dailyUse] of [["", "2"], ["0", ""], ["0", "0"], ["-1", "2"], ["1", "NaN"]]) {
    const status = supplyStatus(quantity, dailyUse);
    assert.equal(status.label, "Supply status unknown");
    assert.equal(status.message, "Enter your remaining medication quantity and daily use to estimate your supply.");
  }
});

test("unsaved quantity changes use the current estimate, and restoring saved inputs restores their status", () => {
  const snapshot = '{"quantity":"14","dailyUse":"2"}';
  const saved = readSupplyInputs(snapshot);
  const statusFor = (quantity: string) => supplyStatus(quantity, saved.dailyUse).label;

  assert.equal(statusFor(saved.quantity), "Supply running low");
  assert.equal(statusFor("16"), "Supply planning");
  assert.equal(statusFor("1"), "Supply may be exhausted");
  assert.equal(statusFor(""), "Supply status unknown");
  const restored = readSupplyInputs(snapshot);
  assert.equal(supplyStatus(restored.quantity, restored.dailyUse).label, "Supply running low");
});
