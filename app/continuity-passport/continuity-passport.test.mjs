import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { demoPatients } from "../../src/data/demo-patients.ts";
import { allergiesStorageKey } from "../components/allergy-storage.ts";
import { requestDemoDataReset } from "../components/demo-data-reset.ts";
import { medicalConditionsStorageKey } from "../components/medical-condition-storage.ts";
import { medicationStorageKey } from "../components/medication-storage.ts";
import { profileStorageKey } from "../components/profile-storage.ts";
import { medicationIssuesStorageKey } from "../medsafe/medication-issues.ts";
import { medicationSupplyStorageKey } from "../medsafe/medication-supply.ts";
import { medicationVerificationStorageKey } from "../medsafe/medication-verification.ts";
import { readHealthSummary } from "../medbridge/medbridge-data.ts";

const component = new URL("../medbridge/health-information-summary.tsx", import.meta.url);
const hook = registerHooks({
  load(url, context, nextLoad) {
    if (url !== component.href) return nextLoad(url, context);
    const { outputText: source } = ts.transpileModule(readFileSync(component, "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: "module", shortCircuit: true, source };
  },
});
const { HealthInformationSummary } = await import(component.href);
hook.deregister();

const [patient] = demoPatients;
const { patientId } = patient;
const medicineId = "fictional-medication";
const profileName = "Fictional patient";
const issueSource = (documentId, text, pageNumber, citationPage) => ({
  documentId,
  values: [{ text, pageNumber }],
  citations: [{ sourceText: text, pageNumber: citationPage, method: "PDF text" }],
  needsSourceReview: false,
});
const savedComparison = {
  version: 1, patientId, comparisonId: "fictional-comparison", completedAt: 1000,
  documents: [{ id: "first", name: "Fictional discharge note" }, { id: "second", name: "Fictional prescription list" }],
  issues: [{
    category: "medications", medicationName: "Fictional medication", requiresHumanVerification: true,
    sources: [issueSource("first", "5 mg daily", 2, 3), issueSource("second", "10 mg daily")],
  }],
};

function setup() {
  const storage = new Map([
    [profileStorageKey(patientId), JSON.stringify({ name: profileName })],
    [medicalConditionsStorageKey(patientId), '["Fictional reported condition"]'],
    [allergiesStorageKey(patientId), '{"unknown":true,"entries":[{"id":"allergy-a","allergen":"Fictional allergen","reaction":"Rash","severity":"Mild"}]}'],
    [medicationStorageKey(patientId), JSON.stringify([{ id: medicineId, name: "Fictional medication", strength: "5 mg" }])],
    [medicationVerificationStorageKey(patientId, medicineId), '{"completed":["name-strength","frequency"]}'],
    [medicationSupplyStorageKey(patientId, medicineId), '{"quantity":"14","dailyUse":"2"}'],
    [medicationIssuesStorageKey(patientId), JSON.stringify(savedComparison)],
  ]);
  const read = (selected = patient) => readHealthSummary(selected, (key) => storage.get(key) ?? null);
  const render = (selected = patient) => renderToStaticMarkup(createElement(HealthInformationSummary, { data: read(selected) }));
  return { storage, read, render };
}

test("combines the current fictional profile and patient-reported information, preserving missing fields and allergy uncertainty", () => {
  const { read, render } = setup();
  const { healthInformation: data } = read();
  assert.equal(data.overview.name, profileName);
  assert.equal(patient.name, undefined, "no built-in patient name");
  assert.deepEqual(data.conditions, ["Fictional reported condition"]);
  assert.equal(data.medications[0].completedTasks, 1);
  assert.equal(data.medications[0].frequency, undefined);
  const html = render();
  for (const expected of [
    profileName, "Reported medical conditions", "Fictional reported condition", "Reported medications",
    "Fictional medication", "Allergy history marked unknown", "Fictional allergen", "Rash", "Mild",
    "1 of 4 tasks reported complete", "require human verification", "Not entered",
  ]) assert.ok(html.includes(expected), expected);
  assert.doesNotMatch(html, /Verified prescription|No known allergies/);
});

test("shows patient-reported supply without resolving the instruction", () => {
  const { storage, render } = setup();
  const html = render();
  for (const expected of ["7 full days of estimated supply", "saved patient-reported inputs"]) assert.ok(html.includes(expected), expected);
  storage.set(medicationSupplyStorageKey(patientId, medicineId), '{"quantity":"1","dailyUse":"2"}');
  assert.match(render(), /0 full days of estimated supply/);
  storage.set(medicationSupplyStorageKey(patientId, medicineId), '{"quantity":"16","dailyUse":"2"}');
  assert.doesNotMatch(render(), /8 full days of estimated supply/);
});

test("old saved two-document comparisons no longer appear in the Passport or its suggested questions", () => {
  const { read, render } = setup();
  const html = render();
  assert.doesNotMatch(html, /Possible discrepancies requiring professional review|document comparison|Fictional discharge note|10 mg daily/i);
  assert.equal("comparison" in read(), false);
  assert.ok(read().suggestedQuestions.every((question) => !/allergy|medication instructions/i.test(question)));
});

test("the Passport no longer includes healthcare barriers or access plans", () => {
  const { read, render } = setup();
  assert.equal("accessPlan" in read().healthInformation, false);
  assert.doesNotMatch(render(), /Healthcare access concerns|barrier|Suggested first step|Alternative step/i);
});

test("isolates the patient’s data and renders neutral missing-data states without making network requests", (t) => {
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected network request"); });
  const { storage, render } = setup();
  const other = { patientId: "DEMO-002" };
  storage.set(profileStorageKey(other.patientId), JSON.stringify({ name: "Another fictional patient" }));
  storage.set(medicationIssuesStorageKey(other.patientId), JSON.stringify(savedComparison));
  const before = [...storage];
  const html = render(other);
  assert.match(html, /Another fictional patient/);
  assert.doesNotMatch(html, /Fictional reported condition|Fictional medication|Fictional allergen|DEMO-001|sliding-fee/);
  assert.match(html, /Not entered/);
  assert.match(html, /Supply information may be incomplete/);
  assert.doesNotMatch(html, /comparison/i);
  assert.deepEqual([...storage], before);
  assert.equal(network.mock.callCount(), 0);
});

test("Clear Demo Data removes saved details from the next Passport snapshot", (t) => {
  const { storage, render } = setup();
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  const browser = Object.assign(new EventTarget(), {
    confirm: () => true,
    localStorage: {
      get length() { return storage.size; },
      key: (index) => [...storage.keys()][index] ?? null,
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
  });
  Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "window", original);
    else delete globalThis.window;
  });
  assert.match(render(), /Fictional reported condition|Fictional discharge note/);
  assert.equal(requestDemoDataReset(), "cleared");
  const html = render();
  assert.ok(!html.includes(profileName), "the saved name is cleared too");
  assert.doesNotMatch(html, /Fictional reported condition|Fictional discharge note|full days of estimated supply|Suggested first step/);
});

test("print styling hides dashboard chrome and form controls while exposing the print-only notes", () => {
  const css = readFileSync(new URL("../medbridge/health-summary-print.css", import.meta.url), "utf8");
  assert.match(css, /@media print/);
  assert.match(css, /\[data-dashboard-chrome\][\s\S]*?\[data-summary-screen-only\][\s\S]*?display: none/);
  assert.match(css, /\[data-summary-print-only\][\s\S]*?display: block/);
  assert.match(css, /\.summary-item[\s\S]*?break-inside: avoid-page/);
  assert.match(css, /break-after: avoid-page/);
});
