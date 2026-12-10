import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { requestDemoDataReset } from "../components/demo-data-reset.ts";
import { medicationStorageKey } from "../components/medication-storage.ts";
import { getMedicationContinuityPlan } from "../medsafe/medication-continuity-plan.ts";
import { medicationIssuesStorageKey } from "../medsafe/medication-issues.ts";
import { medicationSupplyStorageKey } from "../medsafe/medication-supply.ts";
import { medicationVerificationStorageKey } from "../medsafe/medication-verification.ts";

const component = new URL("./medication-access-support.tsx", import.meta.url);
const hook = registerHooks({
  load(url, context, nextLoad) {
    if (url !== component.href) return nextLoad(url, context);
    const { outputText: source } = ts.transpileModule(readFileSync(component, "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
    });
    return { format: "module", shortCircuit: true, source };
  },
});
const { MedicationAccessSupportList } = await import(component.href);
hook.deregister();

const patient = { patientId: "DEMO-001" };
const medicationId = "medication-a";
const profileKey = medicationStorageKey(patient.patientId);
const supplyKey = medicationSupplyStorageKey(patient.patientId, medicationId);
const issuesKey = medicationIssuesStorageKey(patient.patientId);
const verifyKey = medicationVerificationStorageKey(patient.patientId, medicationId);
const supplyPrimary = "Contact your pharmacy or healthcare professional about continued medication access.";
const supplyAlternative = "Ask a community health center or care coordinator about available medication assistance.";
const recordPrimary = "Ask a pharmacist or healthcare professional to review the differing medication instructions.";
const recordAlternative = "Ask a care coordinator or clinic for help arranging a medication review.";

function issueSource(documentId, text, pages, needsSourceReview = false) {
  return {
    documentId,
    values: [{ text, pageNumber: pages[0] }],
    citations: pages.map((pageNumber) => ({ sourceText: text, pageNumber, method: "PDF text" })),
    needsSourceReview,
  };
}

const comparison = {
  version: 1, patientId: patient.patientId, comparisonId: "comparison-a", completedAt: 1000,
  documents: [{ id: "document-a", name: "Fictional discharge summary" }, { id: "document-b", name: "Fictional medication list" }],
  issues: [{
    category: "medications", medicationName: "Fictional medicine", requiresHumanVerification: true,
    sources: [
      issueSource("document-a", "Fictional medicine 5 mg daily", [4, 2, 4]),
      issueSource("document-b", "Fictional medicine 10 mg daily", [undefined], true),
    ],
  }],
};

function setup() {
  const saved = new Map([[profileKey, JSON.stringify([{ id: medicationId, name: "Fictional medicine" }])]]);
  const saveSupply = (quantity, dailyUse = "2") => saved.set(supplyKey, JSON.stringify({ quantity, dailyUse }));
  const saveIssues = (snapshot = comparison) => saved.set(issuesKey, JSON.stringify(snapshot));
  const view = (currentPatient = patient) => renderToStaticMarkup(createElement(MedicationAccessSupportList, {
    concerns: getMedicationContinuityPlan(currentPatient, (key) => saved.get(key) ?? null),
  }));
  return { saved, saveSupply, saveIssues, view };
}

test("displays saved low and insufficient supply using the reported estimate and the same access steps", () => {
  const { saveSupply, view } = setup();
  for (const [quantity, days, label] of [
    ["2", "1 full day", "Supply running low"],
    ["14", "7 full days", "Supply running low"],
    ["1", "0 full days", "Supply may be exhausted"],
    ["0", "0 full days", "Supply may be exhausted"],
  ]) {
    saveSupply(quantity);
    const html = view();
    for (const expected of [days + " of estimated supply", label, "Patient-reported and unverified", supplyPrimary, supplyAlternative]) {
      assert.ok(html.includes(expected), expected);
    }
    assert.doesNotMatch(html, /Differences in medical records|completely run out/);
  }
});

test("keeps supply and record concerns separate with source names, pages, and human-review labels", (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected external request"); });
  const { saved, saveSupply, saveIssues, view } = setup();
  saveSupply("8");
  saveIssues({ ...comparison, issues: [...comparison.issues, ...comparison.issues] });
  saved.set(verifyKey, '{"completed":["name-strength","dose-frequency","continuation","contact"]}');
  const before = [...saved];
  const html = view();
  for (const expected of [
    "Medication supply", "Differences in medical records", "Fictional discharge summary", "Pages 2, 4",
    "Fictional medication list", "Page number unavailable", "Source details need review", "Possible discrepancy. Unverified. Human review required.",
    supplyPrimary, supplyAlternative, recordPrimary, recordAlternative,
  ]) assert.ok(html.includes(expected), expected);
  assert.equal([...html.matchAll(/<h4[^>]*>Fictional medicine<\/h4>/g)].length, 2);
  assert.doesNotMatch(html, /<input\b|<select\b|<button\b|Fictional medicine 10 mg daily/);
  assert.deepEqual([...saved], before);
  assert.equal(fetch.mock.callCount(), 0);
});

test("ignores other patients, unverifiable record entries, and missing or invalid supply", () => {
  const { saved, saveIssues, saveSupply, view } = setup();
  saveSupply("14");
  saveIssues();
  const other = { patientId: "DEMO-002" };
  saved.set(medicationStorageKey(other.patientId), saved.get(profileKey));
  saved.set(medicationIssuesStorageKey(other.patientId), JSON.stringify(comparison));
  assert.match(view(other), /No medication access concerns/);
  assert.match(view(), /Supply running low/);
  saveIssues({ ...comparison, issues: [{ ...comparison.issues[0], requiresHumanVerification: false }] });
  for (const [quantity, dailyUse] of [["16", "2"], ["0", ""], ["10", "0"]]) {
    saveSupply(quantity, dailyUse);
    assert.match(view(), /No medication access concerns/);
  }
});

test("uses updated saved supply and comparison data and returns to the empty state after Clear Demo Data", (t) => {
  const { saved, saveSupply, saveIssues, view } = setup();
  saveSupply("14");
  saveIssues();
  assert.match(view(), /7 full days/);
  saveSupply("0");
  saveIssues({
    ...comparison, comparisonId: "comparison-b", completedAt: 2000,
    documents: [{ ...comparison.documents[0], name: "Updated fictional source" }, comparison.documents[1]],
  });
  assert.match(view(), /0 full days/);
  assert.match(view(), /Updated fictional source/);
  assert.doesNotMatch(view(), /7 full days|Fictional discharge summary/);

  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const browser = new EventTarget();
  Object.assign(browser, {
    confirm: () => true,
    localStorage: {
      get length() { return saved.size; },
      key: (index) => [...saved.keys()][index] ?? null,
      getItem: (key) => saved.get(key) ?? null,
      setItem: (key, value) => saved.set(key, value),
      removeItem: (key) => saved.delete(key),
    },
  });
  Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  });
  assert.equal(requestDemoDataReset(), "cleared");
  assert.match(view(), /No medication access concerns/);
  assert.doesNotMatch(view(), /Fictional medicine|Updated fictional source/);
});
