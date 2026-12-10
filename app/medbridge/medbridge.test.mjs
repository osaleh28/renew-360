import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { requestDemoDataReset, readDemoResetVersion } from "../components/demo-data-reset.ts";
import { medicationStorageKey } from "../components/medication-storage.ts";
import { saveHealthInformationSnapshot } from "../components/use-health-information-storage.ts";
import { medicationIssuesStorageKey } from "../medsafe/medication-issues.ts";
import { medicationSupplyStorageKey } from "../medsafe/medication-supply.ts";
import {
  appointmentPreparationKey, handoffChecklistKey, handoffTasks, isAppointmentDate, readAppointmentPreparation,
  readHealthSummary, readHandoffProgress, updateHandoffProgress,
} from "./medbridge-data.ts";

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
const { AppointmentNotesForPrint, HandoffChecklist, MedBridgeWorkflow } = await import(component.href);
const { HealthInformationSummary } = await import(healthInformation.href);
const { default: ContinuityPassportPage } = await import(legacyRoute.href);
hook.deregister();

const patient = { patientId: "DEMO-001", name: "Fictional patient", age: 48 };
const { patientId } = patient;
const checklist = handoffChecklistKey(patientId);
const preparation = appointmentPreparationKey(patientId);
const profileKey = medicationStorageKey(patientId);
const supplyKey = medicationSupplyStorageKey(patientId, "medication-a");
const issuesKey = medicationIssuesStorageKey(patientId);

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

test("initially displays five unchecked preparation tasks, progress, and working module links", () => {
  const html = renderToStaticMarkup(createElement(MedBridgeWorkflow, { patient }));
  assert.equal([...html.matchAll(/type="checkbox"/g)].length, 5);
  for (const { label, href } of handoffTasks) {
    assert.ok(html.includes(label), label);
    assert.ok(html.includes('href="' + href + '"'), href);
  }
  assert.match(html, /0 of 5 completed/);
  assert.doesNotMatch(html, /checked=""/);
  assert.match(html, /Appointment date \(optional\)/);
  assert.match(html, /Clinic or provider name \(optional\)/);
  assert.match(html, /Questions and preparation notes \(optional\)/);
  assert.match(html, /do not book or confirm an appointment/);
  assert.match(html, /My Health Passport[\s\S]*My Health Information[\s\S]*Prepare for My Appointment[\s\S]*Print My Health Summary/);
  assert.match(html, /<button[^>]*disabled[^>]*>Print \/ Save as PDF/);
  assert.doesNotMatch(html, /demonstration data|Not for clinical use/i);
  assert.match(html, /Reported information and document findings require human verification/);
  assert.match(html, /class="grid gap-3 sm:grid-cols-2"/);
  assert.match(html, /href="#health-information-heading"[^>]*>Review my health information/);
  assert.match(html, /id="health-information-heading"[^>]*>My Health Information/);
  assert.match(html, /href="\/medsafe#medsafe-medications-heading"[^>]*>Open medication supply calculator/);
  assert.doesNotMatch(html, /href="\/(continuity-passport|medsafe|navigator)"/);
});

test("the old Passport route redirects once to the primary health summary", () => {
  assert.throws(ContinuityPassportPage, { digest: "NEXT_REDIRECT;replace;/medbridge;308;" });
});

test("checking and unchecking only the chosen task survives reading the saved snapshot again", (t) => {
  const { storage } = mockBrowser(t);
  const version = readDemoResetVersion();
  const change = (task, checked) => {
    const before = storage.getItem(checklist);
    return saveHealthInformationSnapshot(checklist, updateHandoffProgress(before, task, checked), before, version);
  };
  assert.equal(change("review-medications", true), "saved");
  assert.equal(change("review-passport", true), "saved");
  let completed = readHandoffProgress(storage.getItem(checklist));
  assert.deepEqual(completed, ["review-medications", "review-passport"]);
  const html = renderToStaticMarkup(createElement(HandoffChecklist, { completed }));
  assert.match(html, /2 of 5 completed/);
  assert.equal([...html.matchAll(/checked=""/g)].length, 2);
  assert.equal(change("review-medications", false), "saved");
  completed = readHandoffProgress(storage.getItem(checklist));
  assert.deepEqual(completed, ["review-passport"]);
  assert.deepEqual(readHandoffProgress('{"completed":["invalid","review-passport","review-passport"]}'), ["review-passport"]);
  assert.deepEqual(readHandoffProgress("{"), []);
});

test("appointment preparation saves edits separately by patient and ignores malformed dates and fields", (t) => {
  const { storage } = mockBrowser(t, [[appointmentPreparationKey("DEMO-002"), '{"provider":"Other fictional clinic"}']]);
  const version = readDemoResetVersion();
  const original = { date: "2026-12-10", provider: "Fictional Clinic", questions: "Who should review the records?" };
  assert.equal(saveHealthInformationSnapshot(preparation, original, null, version), "saved");
  assert.deepEqual(readAppointmentPreparation(storage.getItem(preparation)), original);
  const print = renderToStaticMarkup(createElement(AppointmentNotesForPrint, { saved: readAppointmentPreparation(storage.getItem(preparation)) }));
  assert.match(print, /data-summary-print-only/);
  for (const text of ["December 10, 2026", "Fictional Clinic", "Who should review the records?", "do not book or confirm"]) {
    assert.ok(print.includes(text), text);
  }
  assert.doesNotMatch(print, /<input|<button|Other fictional clinic/);
  const updated = { ...original, date: "", provider: "Updated fictional clinic" };
  assert.equal(saveHealthInformationSnapshot(preparation, updated, storage.getItem(preparation), version), "saved");
  assert.deepEqual(readAppointmentPreparation(storage.getItem(preparation)), updated);
  assert.equal(readAppointmentPreparation(storage.getItem(appointmentPreparationKey("DEMO-002"))).provider, "Other fictional clinic");
  assert.deepEqual(readAppointmentPreparation('{"date":"2026-02-30","provider":4,"questions":"Call to ask"}'), { date: "", provider: "", questions: "Call to ask" });
  assert.equal(isAppointmentDate("2028-02-29"), true);
  assert.equal(isAppointmentDate("2026-02-29"), false);
  assert.equal(isAppointmentDate("2026-4-01"), false);
});

test("MedBridge shows saved supply concerns, discrepancies needing human review, and related questions without writes or requests", (t) => {
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected request"); });
  const { storage, entries } = mockBrowser(t, [
    [profileKey, '[{"id":"medication-a","name":"Fictional medication"}]'],
    [supplyKey, '{"quantity":"1","dailyUse":"2"}'],
    [issuesKey, JSON.stringify(comparison)],
  ]);
  const before = [...entries];
  const data = readHealthSummary(patient, storage.getItem);
  const html = renderToStaticMarkup(createElement(HealthInformationSummary, { data }));
  for (const text of ["Fictional medication", "0 full days", "saved patient-reported inputs", "Possible discrepancies requiring professional review", "unverified and require human review", "5 mg daily", "10 mg daily"]) {
    assert.ok(html.includes(text), text);
  }
  for (const text of ["reported supply", "confirm your current medication instructions"]) {
    assert.ok(data.suggestedQuestions.some((question) => question.includes(text)), text);
  }
  assert.doesNotMatch(html, /clinician reviewed|resolved|barrier|Healthcare access concerns/i);
  assert.deepEqual([...entries], before);
  assert.equal(network.mock.callCount(), 0);
});

test("missing, malformed, and other-patient concerns produce an empty state", (t) => {
  const { storage } = mockBrowser(t, [
    [profileKey, null],
    [supplyKey, '{"quantity":"0","dailyUse":"invalid"}'],
    [medicationIssuesStorageKey("DEMO-002"), JSON.stringify(comparison)],
    [handoffChecklistKey("DEMO-002"), '{"completed":["review-passport"]}'],
  ]);
  const data = readHealthSummary(patient, storage.getItem);
  assert.deepEqual(data.healthInformation.supplyConcerns, []);
  assert.equal(data.comparison, undefined);
  assert.deepEqual(data.suggestedQuestions, []);
  assert.match(renderToStaticMarkup(createElement(HealthInformationSummary, { data })), /currently saved/);
  assert.deepEqual(readHandoffProgress(storage.getItem(checklist)), []);
  assert.deepEqual(readAppointmentPreparation(storage.getItem(preparation)), { date: "", provider: "", questions: "" });
});

test("Clear Demo Data deletes progress and preparation notes and prevents an older draft from restoring them", (t) => {
  const { storage } = mockBrowser(t, [
    [checklist, '{"completed":["check-supply"]}'],
    [preparation, '{"date":"2026-12-10","provider":"Fictional Clinic","questions":"Plan a review"}'],
  ]);
  const version = readDemoResetVersion();
  assert.equal(requestDemoDataReset(), "cleared");
  assert.equal(storage.getItem(checklist), null);
  assert.equal(storage.getItem(preparation), null);
  assert.equal(saveHealthInformationSnapshot(preparation, { questions: "Old draft" }, null, version), "changed");
  assert.equal(storage.getItem(preparation), null);
});
