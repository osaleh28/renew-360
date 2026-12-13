import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { profileStorageKey, readPatientProfile } from "./profile-storage.ts";
import { medicationIssuesStorageKey } from "../medsafe/medication-issues.ts";
import { medicationSupplyStorageKey, readSupplyInputs } from "../medsafe/medication-supply.ts";
import { medicationVerificationStorageKey, readMedicationVerification } from "../medsafe/medication-verification.ts";
import { healthInformationChanged, readDemoResetVersion, requestDemoDataReset } from "./demo-data-reset.ts";
import { getMedications, medicationStorageKey } from "./medication-storage.ts";
import { saveHealthInformationSnapshot } from "./use-health-information-storage.ts";

const controls = new URL("./demo-privacy-controls.tsx", import.meta.url);
const notice = new URL("../handoff-intelligence/document-upload-privacy-notice.tsx", import.meta.url);
const hook = registerHooks({
  load(url, context, nextLoad) {
    if (url !== controls.href && url !== notice.href) return nextLoad(url, context);
    const { outputText: source } = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
    });
    return { format: "module", shortCircuit: true, source };
  },
});
const { ClearDemoDataButton } = await import(controls.href);
const { DocumentUploadPrivacyNotice } = await import(notice.href);
hook.deregister();

const patientId = "DEMO-001";
const medications = medicationStorageKey(patientId);
const supply = medicationSupplyStorageKey(patientId, "saved-medication");
const verification = medicationVerificationStorageKey(patientId, "saved-medication");
const progress = profileStorageKey(patientId);
const startRoute = (name) => JSON.stringify({ name });
const issues = medicationIssuesStorageKey(patientId);

function mockBrowser(t, initial, confirm = true) {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const entries = new Map(initial);
  const storage = {
    get length() { return entries.size; },
    key: (index) => [...entries.keys()][index] ?? null,
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: (key) => entries.delete(key),
  };
  const browser = Object.assign(new EventTarget(), { confirm: t.mock.fn(() => confirm), localStorage: storage });
  const changed = t.mock.fn();
  browser.addEventListener(healthInformationChanged, changed);
  Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else delete globalThis.window;
  });
  return { browser, changed, entries, storage };
}

test("offers Clear Demo Data and preserves the current demo when confirmation is canceled", (t) => {
  assert.match(renderToStaticMarkup(createElement(ClearDemoDataButton)), /<button\b[^>]*>Clear Saved Data<\/button>/);
  const { browser, storage, changed } = mockBrowser(t, [[medications, "[]"]], false);
  const version = readDemoResetVersion();
  assert.equal(requestDemoDataReset(), "cancelled");
  assert.equal(storage.getItem(medications), "[]");
  assert.equal(readDemoResetVersion(), version);
  assert.equal(changed.mock.callCount(), 0);
  assert.match(browser.confirm.mock.calls[0].arguments[0], /this browser.*cannot revoke information already sent/);
});

test("confirmation removes saved profile data, medication progress, the patient's name, and comparison excerpts", (t) => {
  const { storage, entries, changed } = mockBrowser(t, [
    [medications, '[{"id":"saved-medication","name":"Fictional medication"}]'],
    ["renew360:medical-conditions:DEMO-001", "[]"],
    ["renew360:allergies:DEMO-001", "[]"],
    [supply, '{"quantity":"6","dailyUse":"1"}'],
    [verification, '{"completed":["contact"]}'],
    [progress, startRoute("Fictional name")],
    [issues, '{"fictionalExcerpt":"Medication issue"}'],
    [medicationStorageKey("DEMO-002"), "[]"],
    ["some-other-app:key", "keep"],
    ["renew360-other:key", "also keep"],
  ]);
  assert.equal(requestDemoDataReset(), "cleared");
  assert.equal(changed.mock.callCount(), 1);
  assert.deepEqual([...entries.keys()].sort(), ["renew360-other:key", "renew360:demo-reset-version", "some-other-app:key"]);
  assert.equal(storage.getItem("some-other-app:key"), "keep");
  assert.equal(storage.getItem("renew360-other:key"), "also keep");
  assert.deepEqual(getMedications(storage.getItem(medications), ["Built-in medication"]), [{ id: "demo-0", name: "Built-in medication" }]);
  assert.deepEqual(readSupplyInputs(storage.getItem(supply)), { quantity: "", dailyUse: "" });
  assert.deepEqual(readMedicationVerification(storage.getItem(verification)), []);
  assert.deepEqual(readPatientProfile(storage.getItem(progress)), { name: "" });
  assert.equal(storage.getItem(issues), null);
});

test("pending saves cannot restore cleared data even when the original storage value was absent", async (t) => {
  const { storage } = mockBrowser(t, []);
  const oldVersion = readDemoResetVersion();
  const { promise, resolve } = Promise.withResolvers();
  const pending = promise.then(() => saveHealthInformationSnapshot(supply, { quantity: "6" }, null, oldVersion));
  assert.equal(requestDemoDataReset(), "cleared");
  resolve();
  assert.equal(await pending, "changed");
  assert.equal(storage.getItem(supply), null);
  const newVersion = readDemoResetVersion();
  assert.equal(saveHealthInformationSnapshot(supply, { quantity: "2" }, null, newVersion), "saved");

  storage.setItem("renew360:demo-reset-version", "another-tab-reset");
  storage.removeItem(supply);
  assert.equal(saveHealthInformationSnapshot(supply, { quantity: "3" }, null, newVersion), "changed");
  assert.equal(storage.getItem(supply), null);
});

test("the saved name persists per patient and stays cleared after reset", (t) => {
  const otherPatient = profileStorageKey("DEMO-002");
  const { storage } = mockBrowser(t, [[otherPatient, startRoute("Another name")]]);
  const version = readDemoResetVersion();
  assert.deepEqual(readPatientProfile(storage.getItem(progress)), { name: "" });
  assert.equal(saveHealthInformationSnapshot(progress, { name: "Fictional name" }, null, version), "saved");
  assert.equal(readPatientProfile(storage.getItem(progress)).name, "Fictional name");
  assert.equal(readPatientProfile(storage.getItem(otherPatient)).name, "Another name");
  assert.equal(requestDemoDataReset(), "cleared");
  assert.equal(saveHealthInformationSnapshot(progress, { name: "Fictional name" }, null, version), "changed");
  assert.equal(storage.getItem(progress), null);
  assert.equal(storage.getItem(otherPatient), null);
});

test("unavailable storage is reported and invalidates pending work in the current tab", (t) => {
  const { storage, changed } = mockBrowser(t, []);
  t.mock.method(storage, "setItem", () => { throw new Error("Storage unavailable"); });
  const version = readDemoResetVersion();
  assert.equal(requestDemoDataReset(), "unavailable");
  assert.notEqual(readDemoResetVersion(), version);
  assert.equal(changed.mock.callCount(), 1);
});

test("the upload notice describes fictional data, local storage, and production AI availability", (t) => {
  const previousEnv = process.env.NODE_ENV;
  t.after(() => {
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  });
  process.env.NODE_ENV = "production";
  const render = () => renderToStaticMarkup(createElement(DocumentUploadPrivacyNotice, { id: "upload-privacy" }));
  const html = render();
  assert.match(html, /id="upload-privacy"/);
  assert.doesNotMatch(html, /fictional|demonstration|synthetic/i);
  assert.match(html, /is saved in this browser/);
  assert.match(html, /Original files stay in browser memory/);
  assert.match(html, /sends its text to OpenAI/, "the live site offers the AI read too");
  assert.match(html, /not your real ones/);
  process.env.NODE_ENV = "development";
  assert.equal(render(), html);
});
