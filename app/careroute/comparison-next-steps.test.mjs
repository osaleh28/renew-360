import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { extractMedicalInformation } from "../../src/lib/extract-medical-information.ts";
import { requestDemoDataReset } from "../components/demo-data-reset.ts";
import { getMedicationContinuityPlan } from "../medsafe/medication-continuity-plan.ts";
import { createMedicationIssuesSnapshot, medicationIssuesStorageKey } from "../medsafe/medication-issues.ts";
import { medicationSupplyStorageKey } from "../medsafe/medication-supply.ts";
import {
  comparisonFindingId, comparisonStorageKey, createComparisonSnapshot, readSavedComparison,
} from "../handoff-intelligence/comparison-snapshot.ts";
import { compareUnifiedDocuments } from "../handoff-intelligence/document-comparison-data.ts";

const componentFiles = [
  "./comparison-next-steps.tsx", "./healthcare-resource-assistance.tsx",
  "./medication-access-support.tsx", "./resource-location.tsx",
  "../handoff-intelligence/document-comparison.tsx", "../handoff-intelligence/comparison-evidence.tsx",
  "../handoff-intelligence/original-document-preview.tsx",
].map((path) => new URL(path, import.meta.url).href);
const comparisonImports = {
  "next/link": "next/link.js",
  "@/src/lib/extract-medical-information": "../../src/lib/extract-medical-information.ts",
  "./comparison-evidence": "./comparison-evidence.tsx",
  "./comparison-snapshot": "./comparison-snapshot.ts",
  "./original-document-preview": "./original-document-preview.tsx",
};
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(componentFiles.includes(context.parentURL) ? comparisonImports[specifier] ?? specifier : specifier, context);
  },
  load(url, context, nextLoad) {
    if (!componentFiles.includes(url)) return nextLoad(url, context);
    const { outputText: source } = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: "module", shortCircuit: true, source };
  },
});
const [
  { ComparisonNextStepsContent }, { HealthcareResourceAssistance }, { MedicationAccessSupportList },
  { DocumentComparison },
] = await Promise.all([0, 1, 2, 4].map((index) => import(componentFiles[index])));
hook.deregister();

const identity = { patientId: "DEMO-001", comparisonId: "fictional-comparison", completedAt: 1000 };
const { patientId, comparisonId } = identity;
const leftText = [
  "Diagnoses: Asthma",
  "Medications:", "- Ramipril 5 mg daily", "- Metformin 500 mg daily",
  "Allergies: No Known Allergies",
  "Follow-Up Instructions: Call the clinic next week.",
].join("\n");
const rightText = [
  "Diagnoses: Asthma", "Medications: Ramipril 10 mg daily", "Allergies: Latex",
  "Follow-Up Instructions: Call the clinic next month.",
].join("\n");

function compare(left = leftText, right = rightText, rightPage = 7) {
  const documents = [
    { id: "left", name: "Fictional discharge.pdf", text: left, pageNumber: 2 },
    { id: "right", name: "Fictional follow-up.pdf", text: right, pageNumber: rightPage },
  ].map(({ id, name, text, pageNumber }) => {
    const sections = [{ text, pageNumber: pageNumber ?? undefined, method: "Selectable text" }];
    return { id, name, sections, items: extractMedicalInformation(id, sections) };
  });
  const result = compareUnifiedDocuments(documents, "left", "right");
  assert.ok(result);
  return result;
}

function renderNextSteps(comparison) {
  return renderToStaticMarkup(createElement(ComparisonNextStepsContent, { comparison }));
}

test("the five supported classifications use the existing evidence and exact review questions", () => {
  const result = compare(leftText.replace("Diagnoses: Asthma", "Diagnoses:\n- Asthma\n- Hypertension"));
  const saved = createComparisonSnapshot(result, identity);
  const comparison = readSavedComparison(patientId, JSON.stringify(saved), null);
  assert.deepEqual(comparison.findings.map(({ category, type }) => [category, type]).sort(), [
    ["allergies", "direct-conflict"],
    ["conditions", "present-in-one"],
    ["follow-up", "different-value"],
    ["medications", "different-value"],
    ["medications", "present-in-one"],
  ]);
  const html = renderNextSteps(comparison);
  for (const question of [
    "Ask a pharmacist or healthcare professional to confirm your current medication instructions.",
    "Ask whether the medication was intentionally changed or simply not documented.",
    "Ask your healthcare professional to review the differences in your medical history.",
    "Ask a healthcare professional to verify and update your allergy information.",
    "Ask which follow-up instructions are current.",
  ]) assert.equal(html.split(question).length - 1, 1);
  assert.equal(html.match(/Human review required/g)?.length, 5);
  assert.match(html, /Fictional discharge\.pdf<\/span> · Page 2/);
  assert.match(html, /Fictional follow-up\.pdf<\/span> · Page 7/);
  assert.match(html, /No matching entry identified/);
  assert.doesNotMatch(html, /medication was stopped|clinically verified/i);
});

test("missing category coverage, missing pages and mismatched evidence remain distinct", () => {
  const missingCategory = createComparisonSnapshot(compare("Medications: Ramipril 5 mg daily", "Allergies: Latex"), identity);
  assert.deepEqual(missingCategory.findings, []);

  const unknownPage = compare("Medications: Ramipril 5 mg daily", "Medications: Ramipril 10 mg daily", null);
  const saved = createComparisonSnapshot(unknownPage, identity);
  assert.match(renderNextSteps(saved), /Page number unavailable/);
  saved.findings[0].sources[1].citations[0].documentId = "wrong";
  assert.deepEqual(readSavedComparison(patientId, JSON.stringify(saved), null).findings, []);
});

test("the empty state offers Compare My Records, and comparison evidence links round-trip without patient data in the URL", () => {
  const empty = renderNextSteps(undefined);
  assert.match(empty, /No document comparison findings are currently saved\./);
  assert.match(empty, /href="\/handoff-intelligence#document-comparison"[^>]*>Compare My Records/);
  const saved = createComparisonSnapshot(compare(), identity);
  const care = renderNextSteps(saved);
  const evidence = renderToStaticMarkup(createElement(DocumentComparison, {
    documents: [], selection: { firstId: "", secondId: "" }, savedComparison: saved,
    onCompare() {}, onSelectionChange() {},
  }));
  assert.match(evidence, /href="\/careroute#my-next-steps"[^>]*>What should I do next\?/);
  assert.match(evidence, /Latest Saved Comparison Results/);
  assert.match(evidence, /<blockquote[^>]*>- Ramipril 5 mg daily<\/blockquote>/);
  for (const [index] of saved.findings.entries()) {
    const target = comparisonFindingId(comparisonId, index);
    assert.ok(care.includes(`href="/handoff-intelligence#${target}"`));
    assert.ok(evidence.includes(`id="${target}"`));
  }
  assert.doesNotMatch(care, /href="[^"]*(?:\?|DEMO-001|ramipril)/i);
});

test("older MedSafe excerpts appear once in My Next Steps while Medication Access Support retains supply", () => {
  const legacy = createMedicationIssuesSnapshot(compare(), identity);
  legacy.issues.push(structuredClone(legacy.issues[0]));
  const raw = JSON.stringify(legacy);
  const saved = readSavedComparison(patientId, null, raw);
  assert.equal(saved.findings.length, 1);
  assert.equal(renderNextSteps(saved).match(/Medication instructions differ · ramipril/g)?.length, 1);
  const actions = getMedicationContinuityPlan({ patientId, medications: ["Ramipril"] }, (key) =>
    key === medicationIssuesStorageKey(patientId) ? raw :
      key === medicationSupplyStorageKey(patientId, "demo-0") ? '{"quantity":"2","dailyUse":"1"}' : null);
  assert.ok(actions.some(({ source }) => source === "medical-record-discrepancy"));
  const html = renderToStaticMarkup(createElement(MedicationAccessSupportList, { concerns: actions, showRecordDifferences: false }));
  assert.match(html, /Medication supply/);
  assert.doesNotMatch(html, /Differences in medical records|Fictional discharge/);
});

test("save keys and read validation isolate patients, and Clear Demo Data removes both evidence snapshots", (t) => {
  const comparison = compare();
  const raw = JSON.stringify(createComparisonSnapshot(comparison, identity));
  const legacy = JSON.stringify(createMedicationIssuesSnapshot(comparison, identity));
  const other = "DEMO-002";
  assert.notEqual(comparisonStorageKey(patientId), comparisonStorageKey(other));
  assert.equal(readSavedComparison(other, raw, legacy), undefined);
  const entries = new Map([[comparisonStorageKey(patientId), raw], [medicationIssuesStorageKey(patientId), legacy]]);
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      confirm: () => true,
      localStorage: {
        get length() { return entries.size; },
        key: (index) => [...entries.keys()][index],
        setItem: (key, value) => entries.set(key, value),
        removeItem: (key) => entries.delete(key),
      },
    }),
  });
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  });
  assert.equal(requestDemoDataReset(), "cleared");
  const saved = readSavedComparison(patientId, entries.get(comparisonStorageKey(patientId)) ?? null,
    entries.get(medicationIssuesStorageKey(patientId)) ?? null);
  assert.match(renderNextSteps(saved), /No document comparison findings are currently saved\./);
});

test("resource assistance exposes official links without automatically requesting services or requiring location", (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("render requested an external service"));
  const html = renderToStaticMarkup(createElement(HealthcareResourceAssistance));
  for (const text of [
    "HRSA Find a Health Center", "Medicare Help with Drug Costs", "Find nearby pharmacies",
    "Medicaid Transportation Information", "HealthCare.gov Plans and Prices", "USAGov State Motor Vehicle Services",
    "Use a ZIP code or current location (optional)",
  ]) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /[?&]zip=|<iframe|<img/);
  assert.equal(fetch.mock.callCount(), 0);
});
