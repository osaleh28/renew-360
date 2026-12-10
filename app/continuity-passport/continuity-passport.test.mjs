import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { demoPatients } from "../../src/data/demo-patients.ts";
import { accessProgressKey } from "../careroute/healthcare-access-progress.ts";
import { allergiesStorageKey } from "../components/allergy-storage.ts";
import { requestDemoDataReset } from "../components/demo-data-reset.ts";
import { healthcareBarrierStorageKey } from "../components/healthcare-barrier-storage.ts";
import { medicalConditionsStorageKey } from "../components/medical-condition-storage.ts";
import { medicationStorageKey } from "../components/medication-storage.ts";
import { medicationIssuesStorageKey } from "../medsafe/medication-issues.ts";
import { medicationSupplyStorageKey } from "../medsafe/medication-supply.ts";
import { medicationVerificationStorageKey } from "../medsafe/medication-verification.ts";
import { readHealthSummary } from "../medbridge/medbridge-data.ts";
import { comparisonStorageKey } from "../handoff-intelligence/comparison-snapshot.ts";
import { findingReviewId } from "../handoff-intelligence/finding-review.ts";
import { findingFollowUpsStorageKey } from "../careroute/finding-follow-up.ts";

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
const barriers = [
  { id: "insurance", type: "Insurance coverage", situation: "uninsured" },
  { id: "transport", type: "Transportation", situation: "transportation-difficulty" },
  { id: "unsure", type: "Medication access", situation: "not-sure" },
];

function setup() {
  const storage = new Map([
    [medicalConditionsStorageKey(patientId), '["Fictional reported condition"]'],
    [allergiesStorageKey(patientId), '{"unknown":true,"entries":[{"id":"allergy-a","allergen":"Fictional allergen","reaction":"Rash","severity":"Mild"}]}'],
    [medicationStorageKey(patientId), JSON.stringify([{ id: medicineId, name: "Fictional medication", strength: "5 mg" }])],
    [medicationVerificationStorageKey(patientId, medicineId), '{"completed":["name-strength","frequency"]}'],
    [medicationSupplyStorageKey(patientId, medicineId), '{"quantity":"14","dailyUse":"2"}'],
    [medicationIssuesStorageKey(patientId), JSON.stringify(savedComparison)],
    [healthcareBarrierStorageKey(patientId), JSON.stringify(barriers)],
    [accessProgressKey(patientId, "insurance"), '{"status":"did-not-work"}'],
    [accessProgressKey(patientId, "transport"), '{"status":"worked"}'],
    [accessProgressKey(patientId, "unsure"), '{"status":"worked"}'],
  ]);
  const read = (selected = patient) => readHealthSummary(selected, (key) => storage.get(key) ?? null);
  const render = (selected = patient) => renderToStaticMarkup(createElement(HealthInformationSummary, { data: read(selected) }));
  return { storage, read, render };
}

test("combines the current fictional profile and patient-reported information, preserving missing fields and allergy uncertainty", () => {
  const { read, render } = setup();
  const { healthInformation: data } = read();
  assert.equal(data.overview.name, patient.name);
  assert.deepEqual(data.conditions, ["Fictional reported condition"]);
  assert.equal(data.medications[0].completedTasks, 1);
  assert.equal(data.medications[0].frequency, undefined);
  const html = render();
  for (const expected of [
    patient.name, patientId, "Reported medical conditions", "Fictional reported condition", "Reported medications",
    "Fictional medication", "Allergy history marked unknown", "Fictional allergen", "Rash", "Mild",
    "1 of 4 tasks reported complete", "require human verification", "Not entered",
  ]) assert.ok(html.includes(expected), expected);
  assert.doesNotMatch(html, /Verified prescription|No known allergies/);
});

test("shows patient-reported supply and attributed document discrepancies without resolving either instruction", () => {
  const { storage, render } = setup();
  const html = render();
  for (const expected of [
    "7 full days of estimated supply", "saved patient-reported inputs", "Possible discrepancies requiring professional review",
    "Document-extracted information", "Fictional discharge note · Pages 2, 3",
    "Fictional prescription list · Page number unavailable", "5 mg daily", "10 mg daily",
  ]) assert.ok(html.includes(expected), expected);
  storage.set(medicationSupplyStorageKey(patientId, medicineId), '{"quantity":"1","dailyUse":"2"}');
  assert.match(render(), /0 full days of estimated supply/);
  storage.set(medicationSupplyStorageKey(patientId, medicineId), '{"quantity":"16","dailyUse":"2"}');
  assert.doesNotMatch(render(), /8 full days of estimated supply/);
});

test("uses the latest broader comparison once, retaining exact quotes, pages, and unresolved questions", () => {
  const { storage, read, render } = setup();
  const latest = {
    version: 1, patientId, comparisonId: "latest-fictional-comparison", completedAt: 2000,
    documents: [{ id: "a", name: "New fictional document" }, { id: "b", name: "Other new fictional document" }],
    findings: [{
      category: "allergies", type: "direct-conflict", description: "The records describe different allergy information.",
      sources: [
        {
          values: [{ text: "No Known Allergies" }],
          citations: [{ documentId: "a", sourceText: "Allergies: No Known Allergies", pageNumber: 1, method: "PDF text" }],
          incomplete: true,
        },
        {
          values: [{ text: "Latex", pageNumber: 8 }],
          citations: [{ documentId: "b", sourceText: "Allergies: Latex", pageNumber: 8, method: "PDF text" }],
          incomplete: false,
        },
      ],
    }],
  };
  storage.set(comparisonStorageKey(patientId), JSON.stringify(latest));
  const html = render();
  for (const text of [
    "Allergy information differs", "New fictional document · Page 1", "Other new fictional document · Page 8",
    "Allergies: Latex", "Some page numbers are unavailable", "Source details need extra review",
    "/handoff-intelligence#comparison-evidence-latest-fictional-comparison-1",
  ]) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /Fictional discharge note|10 mg daily/);
  assert.ok(read().suggestedQuestions.includes("Ask a healthcare professional to verify and update your allergy information."));
});

test("prints barriers, recommendations, and only applicable user-reported outcomes", () => {
  const { read, render } = setup();
  const html = render();
  assert.match(html, /I do not have health insurance/);
  assert.match(html, /Alternative step/);
  assert.match(html, /Reported that the first step didn’t work/);
  assert.match(html, /Reported that the first step worked/);
  assert.match(html, /I’m not sure yet/);
  assert.equal(read().healthInformation.accessPlan.find(({ barrier }) => barrier.id === "unsure").status, undefined);
  assert.equal(html.match(/I do not have health insurance/g)?.length, 1);
  assert.doesNotMatch(html, /Appointment scheduled|Barrier resolved|Services received/i);
});

test("the Passport pairs saved patient-reported follow-up with its source excerpts and review warning", () => {
  const { storage, read, render } = setup();
  const { comparison } = read();
  const findingId = findingReviewId(comparison, comparison.findings[0]);
  const key = findingFollowUpsStorageKey(comparison);
  assert.doesNotMatch(render(), /Patient-reported follow-up/);
  storage.set(key, JSON.stringify({
    version: 1, patientId, comparisonId: comparison.comparisonId, statuses: { [findingId]: "answer-received" },
  }));
  const html = render();
  assert.match(html, /unverified and require human review/);
  assert.match(html, /Fictional discharge note · Pages 2, 3[\s\S]*5 mg daily[\s\S]*Fictional prescription list · Page number unavailable[\s\S]*10 mg daily[\s\S]*Patient-reported follow-up<\/strong> · I received an answer/);
  assert.doesNotMatch(html, /clinically resolved|clinically verified/);
});

test("isolates the patient’s data and renders neutral missing-data states without making network requests", (t) => {
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected network request"); });
  const { storage, render } = setup();
  const other = { patientId: "DEMO-002", name: "Another fictional patient", age: 35 };
  storage.set(medicationIssuesStorageKey(other.patientId), JSON.stringify(savedComparison));
  const before = [...storage];
  const html = render(other);
  assert.match(html, /Another fictional patient/);
  assert.doesNotMatch(html, /Fictional reported condition|Fictional medication|Fictional allergen|DEMO-001|sliding-fee/);
  assert.match(html, /Not entered/);
  assert.match(html, /Supply information may be incomplete/);
  assert.match(html, /No document comparison findings are currently saved/);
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
  assert.ok(html.includes(patient.name));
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
