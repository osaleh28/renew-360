import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { requestDemoDataReset } from "../components/demo-data-reset.ts";
import { medicationStorageKey } from "../components/medication-storage.ts";
import { profileStorageKey } from "../components/profile-storage.ts";
import { medicationIssuesStorageKey } from "../medsafe/medication-issues.ts";
import { medicationSupplyStorageKey } from "../medsafe/medication-supply.ts";
import { readHealthSummary } from "./medbridge-data.ts";

const component = new URL("./medbridge-workflow.tsx", import.meta.url);
const healthInformation = new URL("./health-information-summary.tsx", import.meta.url);
const legacyRoute = new URL("../continuity-passport/page.tsx", import.meta.url);
const appRoot = new URL("../", import.meta.url);
const projectRoot = new URL("../../", import.meta.url);
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL === legacyRoute.href && specifier === "next/navigation") return nextResolve("next/navigation.js", context);
    if (context.parentURL?.startsWith(appRoot.href) && !context.parentURL.includes("/node_modules/")) {
      if (specifier === "next/link") return nextResolve("next/link.js", context);
      const alias = specifier.startsWith("@/");
      if (alias || specifier.startsWith("./") || specifier.startsWith("../")) {
        const target = alias ? new URL(specifier.slice(2), projectRoot) : new URL(specifier, context.parentURL);
        const source = [target.href, target.href + ".ts", target.href + ".tsx"]
          .find((href) => /\.tsx?$/.test(href) && existsSync(fileURLToPath(href)));
        if (source) return nextResolve(source, context);
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.startsWith(appRoot.href) || !url.endsWith(".tsx")) return nextLoad(url, context);
    const { outputText: source } = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: "module", shortCircuit: true, source };
  },
});
const { MedBridgeWorkflow } = await import(component.href);
const { HealthInformationSummary } = await import(healthInformation.href);
const { default: ContinuityPassportPage } = await import(legacyRoute.href);
hook.deregister();

const patient = { patientId: "DEMO-001" };
const { patientId } = patient;
const medicationsKey = medicationStorageKey(patientId);
const supplyKey = medicationSupplyStorageKey(patientId, "medication-a");
const issuesKey = medicationIssuesStorageKey(patientId);
// Keys earlier versions used for the removed checklist and appointment notes.
const oldChecklistKey = "renew360:medbridge-checklist:" + JSON.stringify(patientId);
const oldPreparationKey = "renew360:medbridge-preparation:" + JSON.stringify(patientId);

function recordSource(documentId, text, pageNumber) {
  return { documentId, values: [{ text, pageNumber }], citations: [{ sourceText: text, pageNumber, method: "PDF text" }], needsSourceReview: false };
}
const comparison = {
  version: 1, patientId, comparisonId: "fictional-comparison", completedAt: 1000,
  documents: [{ id: "a", name: "Fictional discharge note" }, { id: "b", name: "Fictional medication list" }],
  issues: [{
    category: "medications", medicationName: "Fictional medication", requiresHumanVerification: true,
    sources: [recordSource("a", "5 mg daily", 2), recordSource("b", "10 mg daily", 7)],
  }],
};

function mockBrowser(t, initial = []) {
  const entries = new Map(initial);
  const storage = {
    get length() { return entries.size; },
    key: (index) => [...entries.keys()][index] ?? null,
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: (key) => entries.delete(key),
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    value: Object.assign(new EventTarget(), { localStorage: storage, confirm: () => true }), configurable: true,
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "window", original);
    else delete globalThis.window;
  });
  return { entries, storage };
}

test("the Passport shows records, My Health Information and printing, with no checklist, appointment notes or supply", () => {
  const html = renderToStaticMarkup(createElement(MedBridgeWorkflow, { patient }));
  assert.match(html, /My Health Passport[\s\S]*My Health Information[\s\S]*Print My Health Summary/);
  assert.doesNotMatch(html, /type="checkbox"|Prepare for My Appointment|preparation checklist|Appointment date|appointment notes|supply/i);
  assert.match(html, /What you entered on Home under Manage My Information/);
  assert.match(html, /<button[^>]*disabled[^>]*>Print \/ Save as PDF/);
  assert.match(html, /Reported information and document findings require human verification/);
  assert.match(html, /id="health-information-heading"[^>]*>My Health Information/);
  assert.doesNotMatch(html, /href="\/(continuity-passport|medsafe|navigator)/);
  assert.doesNotMatch(html, /demonstration data|Not for clinical use/i);
});

test("the old Passport route redirects once to the primary health summary", () => {
  assert.throws(ContinuityPassportPage, { digest: "NEXT_REDIRECT;replace;/health-passport;308;" });
});

test("My Health Information carries over what was entered on Home, and ignores saved supply and old comparisons, without writes or requests", (t) => {
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected request"); });
  const { storage, entries } = mockBrowser(t, [
    [profileStorageKey(patientId), JSON.stringify({ name: "Fictional patient", dateOfBirth: "1985-03-04", insurance: "Fictional Medicaid, member ID 000111" })],
    [medicationsKey, '[{"id":"medication-a","name":"Fictional medication","strength":"5 mg"}]'],
    [supplyKey, '{"quantity":"1","dailyUse":"2"}'],
    [issuesKey, JSON.stringify(comparison)],
  ]);
  const before = [...entries];
  const data = readHealthSummary(patient, storage.getItem);
  const html = renderToStaticMarkup(createElement(HealthInformationSummary, { data }));
  for (const text of ["Fictional patient", "March 4, 1985", "Fictional Medicaid, member ID 000111", "Fictional medication", "5 mg"]) {
    assert.ok(html.includes(text), text);
  }
  assert.doesNotMatch(html, /supply|full days|Possible discrepancies requiring professional review|10 mg daily/i);
  assert.deepEqual(Object.keys(data), ["healthInformation"]);
  assert.deepEqual([...entries], before);
  assert.equal(network.mock.callCount(), 0);
});

test("missing and other-patient details show Not entered", (t) => {
  const { storage } = mockBrowser(t, [
    [profileStorageKey("DEMO-002"), JSON.stringify({ name: "Another fictional patient", insurance: "Other plan" })],
    [medicationIssuesStorageKey("DEMO-002"), JSON.stringify(comparison)],
  ]);
  const html = renderToStaticMarkup(createElement(HealthInformationSummary, { data: readHealthSummary(patient, storage.getItem) }));
  assert.match(html, /Not entered/);
  assert.doesNotMatch(html, /Another fictional patient|Other plan|comparison/i);
});

test("Clear Saved Data also removes checklist and appointment notes saved by earlier versions", (t) => {
  const { storage } = mockBrowser(t, [
    [oldChecklistKey, '{"completed":["check-supply"]}'],
    [oldPreparationKey, '{"date":"2026-12-10","provider":"Fictional Clinic","questions":"Plan a review"}'],
  ]);
  assert.equal(requestDemoDataReset(), "cleared");
  assert.equal(storage.getItem(oldChecklistKey), null);
  assert.equal(storage.getItem(oldPreparationKey), null);
});
