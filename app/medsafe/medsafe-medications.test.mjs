import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { getMedications, medicationStorageKey } from "../components/medication-storage.ts";

const componentUrl = new URL("./medsafe-medications.tsx", import.meta.url);
const issuesUrl = new URL("./medication-issues-list.tsx", import.meta.url);
const actionPlanUrl = new URL("./medication-continuity-action-plan.tsx", import.meta.url);
const componentUrls = new Set([
  componentUrl.href,
  issuesUrl.href,
  actionPlanUrl.href,
  new URL("./medication-supply-calculator.tsx", import.meta.url).href,
  new URL("./medication-verification-checklist.tsx", import.meta.url).href,
]);
const hook = registerHooks({
  load(url, context, nextLoad) {
    if (!componentUrls.has(url)) return nextLoad(url, context);
    const { outputText: source } = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
    });
    return { format: "module", shortCircuit: true, source };
  },
});
const { MedicationList } = await import(componentUrl.href);
const { MedicationIssuesList } = await import(issuesUrl.href);
const { MedicationContinuityActions } = await import(actionPlanUrl.href);
hook.deregister();

function render(snapshot, initialNames = []) {
  return renderToStaticMarkup(createElement(MedicationList, { patientId: "DEMO-001", entries: getMedications(snapshot, initialNames) }));
}

test("shows the current fictional patient's stored medications and available details", () => {
  assert.equal(medicationStorageKey("DEMO-001"), "renew360:medications:DEMO-001");
  const html = render(JSON.stringify([
    { id: "one", name: "Fictional medication A", strength: "10 mg/tablet", frequency: "Each morning" },
    { id: "two", name: "Fictional medication B", frequency: "Once a week" },
  ]), ["Seed medication"]);
  assert.match(html, /<h3[^>]*>Fictional medication A<\/h3>/);
  assert.match(html, /<h3[^>]*>Fictional medication B<\/h3>/);
  assert.match(html, /<dt[^>]*>Strength<\/dt><dd[^>]*>10 mg\/tablet<\/dd>/);
  assert.match(html, /<dt[^>]*>Frequency<\/dt><dd[^>]*>Each morning<\/dd>/);
  assert.match(html, /<dt[^>]*>Frequency<\/dt><dd[^>]*>Once a week<\/dd>/);
  assert.equal([...html.matchAll(/Estimated full days remaining: Not calculated/g)].length, 2);
  assert.equal([...html.matchAll(/Supply status unknown/g)].length, 2);
  assert.doesNotMatch(html, /Seed medication/);
});

test("shows missing fields and leaves dose, supply, and verification independent of free text", () => {
  const html = render(JSON.stringify([
    { id: "one", name: "Fictional medication", strength: "10 mg", frequency: "  ", notes: "Example note about 30 pills" },
  ]));
  assert.match(html, /<dt[^>]*>Dose<\/dt><dd[^>]*>Not entered<\/dd>/);
  assert.match(html, /<dt[^>]*>Frequency<\/dt><dd[^>]*>Not entered<\/dd>/);
  assert.match(html, /<legend[^>]*>Days of Supply<\/legend>/);
  assert.match(html, /Estimated full days remaining: Not calculated/);
  assert.match(html, /Estimates use patient-reported, unverified inputs/);
  assert.match(html, /<output[^>]*aria-live="polite"[^>]*aria-atomic="true"/);
  assert.match(html, /<span aria-hidden="true"[^>]*>\?<\/span>Supply status unknown/);
  assert.match(html, /Enter your remaining medication quantity and daily use to estimate your supply\./);
  assert.match(html, /<dt[^>]*>Verification status<\/dt><dd[^>]*>Requires verification<\/dd>/);
  assert.doesNotMatch(html, /30 pills/);
});

test("shows the empty state for a new profile and for a saved empty list", () => {
  for (const html of [render(null), render("[]", ["Seed medication"])]) {
    assert.match(html, /No medications have been entered/);
    assert.match(html, /My Health Information on the Dashboard/);
    assert.doesNotMatch(html, /<li\b|Seed medication/);
  }
});

test("preserves the dashboard's name-only fallback for missing or unreadable storage", () => {
  for (const snapshot of [null, "{", '[{"id":"bad","name":7}]']) {
    const html = render(snapshot, ["Seed medication"]);
    assert.match(html, /<h3[^>]*>Seed medication<\/h3>/);
    assert.match(html, /<dt[^>]*>Frequency<\/dt><dd[^>]*>Not entered<\/dd>/);
    assert.doesNotMatch(html, />Strength</);
  }
});

test("renders a separate, initially unchecked user-reported checklist on every medication card", () => {
  const html = render(JSON.stringify([
    { id: "one", name: "Fictional medication A" },
    { id: "two", name: "Fictional medication B" },
  ]));
  assert.equal([...html.matchAll(/Medication Verification Checklist/g)].length, 2);
  assert.equal([...html.matchAll(/0 of 4 tasks completed/g)].length, 2);
  assert.equal([...html.matchAll(/type="checkbox"/g)].length, 8);
  assert.doesNotMatch(html, /<input[^>]*\bchecked(?:=|\s|\/>)/);
  assert.match(html, /Confirm medication name and strength/);
  assert.match(html, /Confirm prescribed dose and frequency/);
  assert.match(html, /Confirm whether medication should be continued/);
  assert.match(html, /Identify a pharmacy or healthcare professional to contact/);
  assert.match(html, /Checklist progress is user-reported/);
  assert.equal([...html.matchAll(/>Requires verification</g)].length, 2);
});

test("displays archived medication issues separately with both source documents and exact quotations", () => {
  const firstQuote = "Ramipril\n  5 mg daily.";
  const secondQuote = "Ramipril 10 mg daily.";
  const snapshot = {
    version: 1, patientId: "DEMO-001", comparisonId: "test", completedAt: 1000,
    documents: [{ id: "first", name: "First record.pdf" }, { id: "second", name: "Second record.pdf" }],
    issues: [{
      category: "medications", medicationName: "ramipril", requiresHumanVerification: true,
      sources: [
        { documentId: "first", values: [{ text: "Ramipril 5 mg daily", pageNumber: 2 }],
          citations: [{ sourceText: firstQuote, pageNumber: 2, method: "PDF text" }], needsSourceReview: false },
        { documentId: "second", values: [{ text: "Ramipril 10 mg daily", pageNumber: 7 }],
          citations: [{ sourceText: secondQuote, pageNumber: 7, method: "AI-assisted" }], needsSourceReview: true },
      ],
    }],
  };
  const html = renderToStaticMarkup(createElement(MedicationIssuesList, { snapshot }));
  assert.match(html, /Possible discrepancy · Unverified · Human review required/);
  assert.match(html, /First record\.pdf/);
  assert.match(html, /Second record\.pdf/);
  assert.match(html, /Page 2 · PDF text/);
  assert.match(html, /Page 7 · AI-assisted/);
  assert.ok(html.includes(firstQuote) && html.includes(secondQuote));
  assert.match(html, /Source details need extra review/);
  assert.doesNotMatch(html, /<button|<input/);
  assert.match(renderToStaticMarkup(createElement(MedicationIssuesList)), /No medication issues are saved/);
});

test("shows read-only continuity actions with source labels and identifies record differences as unverified", () => {
  const actions = [
    { id: "supply", medicationName: "Fictional medicine", concern: "Supply running low",
      nextStep: "Contact your pharmacy or healthcare professional to plan ahead.", source: "patient-reported-supply" },
    { id: "records", concern: "Medication information differs",
      nextStep: "Ask a pharmacist or healthcare professional to review the documented instructions.", source: "medical-record-discrepancy" },
  ];
  const html = renderToStaticMarkup(createElement(MedicationContinuityActions, { actions }));
  assert.match(html, /Fictional medicine/);
  assert.match(html, /Supply running low/);
  assert.match(html, /Patient-reported supply information/);
  assert.match(html, /Medication name unavailable/);
  assert.match(html, /Medical-record discrepancy · Unverified/);
  assert.match(html, /Ask a pharmacist/);
  assert.doesNotMatch(html, /<form|<button|<input/);
  assert.match(renderToStaticMarkup(createElement(MedicationContinuityActions, { actions: [] })), /No actions are listed/);
});
