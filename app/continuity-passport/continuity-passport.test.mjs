import assert from "node:assert/strict";
import { listStatusStorageKey } from "../components/list-status.ts";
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
    [profileStorageKey(patientId), JSON.stringify({ name: profileName, dateOfBirth: "1985-03-04", insurance: "Fictional Medicaid, member ID 000111" })],
    [medicalConditionsStorageKey(patientId), '["Fictional reported condition"]'],
    [allergiesStorageKey(patientId), '{"unknown":true,"entries":[{"id":"allergy-a","allergen":"Fictional allergen","reaction":"Rash","severity":"Mild"}]}'],
    [medicationStorageKey(patientId), JSON.stringify([{ id: medicineId, name: "Fictional medication", strength: "5 mg" }])],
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
  assert.equal(data.overview.dateOfBirth, "1985-03-04");
  assert.equal(data.overview.insurance, "Fictional Medicaid, member ID 000111");
  assert.equal(data.medications[0].frequency, undefined);
  const html = render();
  for (const expected of [
    profileName, "Reported medical conditions", "Fictional reported condition", "Reported medications",
    "Fictional medication", "Marked not sure / unknown", "Fictional allergen", "Rash", "Mild",
    "March 4, 1985", "Fictional Medicaid, member ID 000111", "require human verification", "Not entered",
  ]) assert.ok(html.includes(expected), expected);
  assert.doesNotMatch(html, /Verified prescription|No known allergies/);
});

test("None and Not sure / Unknown checked on Home show in the Passport in place of an empty list", () => {
  const { storage, read, render } = setup();
  storage.set(medicalConditionsStorageKey(patientId), "[]");
  storage.set(medicationStorageKey(patientId), "[]");
  storage.set(allergiesStorageKey(patientId), '{"unknown":false,"none":true,"entries":[]}');
  storage.set(listStatusStorageKey("medical-conditions", patientId), '{"status":"none"}');
  storage.set(listStatusStorageKey("medications", patientId), '{"status":"unknown"}');
  const { healthInformation: data } = read();
  assert.equal(data.conditionsStatus, "none");
  assert.equal(data.medicationsStatus, "unknown");
  assert.equal(data.allergies.none, true);
  const html = render();
  for (const expected of ["No medical conditions.", "Not sure / Unknown.", "No known allergies."]) assert.ok(html.includes(expected), expected);
  assert.doesNotMatch(html, /Not entered\.<\/p>/);
  storage.delete(listStatusStorageKey("medications", patientId));
  assert.match(render(), /Not entered\./, "an empty list with nothing checked still says Not entered");
});

test("the Passport no longer shows medication supply concerns or verification checklists, even with saved supply data", () => {
  const { read, render } = setup();
  assert.equal("supplyConcerns" in read().healthInformation, false);
  assert.doesNotMatch(render(), /supply|tasks reported complete|checklist/i);
});

test("old saved two-document comparisons no longer appear in the Passport or its suggested questions", () => {
  const { read, render } = setup();
  const html = render();
  assert.doesNotMatch(html, /Possible discrepancies requiring professional review|document comparison|Fictional discharge note|10 mg daily/i);
  assert.equal("comparison" in read(), false);
  assert.equal("suggestedQuestions" in read(), false);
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
  assert.doesNotMatch(html, /supply/i);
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
