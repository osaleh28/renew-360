import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { accessProgressKey } from "../careroute/healthcare-access-progress.ts";
import { requestDemoDataReset } from "../components/demo-data-reset.ts";
import { healthcareBarrierStorageKey } from "../components/healthcare-barrier-storage.ts";
import { appointmentPreparationKey } from "../medbridge/medbridge-data.ts";
import { medicationStorageKey } from "../components/medication-storage.ts";
import { medicationIssuesStorageKey } from "../medsafe/medication-issues.ts";
import { medicationSupplyStorageKey } from "../medsafe/medication-supply.ts";
import { navigatorQuestions, readNavigatorAnswer } from "./navigator-answers.ts";
import { followUpLabel, initialNavigatorStep, navigatorTopics, nextNavigatorStep, readNavigatorFollowUp } from "./navigator-conversation.ts";

const component = new URL("./guided-navigator.tsx", import.meta.url);
const hook = registerHooks({
  load(url, context, nextLoad) {
    if (url !== component.href) return nextLoad(url, context);
    const { outputText: source } = ts.transpileModule(readFileSync(component, "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: "module", shortCircuit: true, source };
  },
});
const { GuidedNavigator, NavigatorAnswerPanel } = await import(component.href);
hook.deregister();

const patient = { patientId: "DEMO-001", name: "Fictional patient", age: 48 };
const { patientId } = patient;
const issuesKey = medicationIssuesStorageKey(patientId);
const profileKey = medicationStorageKey(patientId);
const supplyKey = medicationSupplyStorageKey(patientId, "medication-a");
const barrierKey = healthcareBarrierStorageKey(patientId);
const accessKey = accessProgressKey(patientId, "insurance");

function source(documentId, text, pageNumber) {
  return {
    documentId,
    values: [{ text, pageNumber }],
    citations: [{ sourceText: text, pageNumber, method: "PDF text" }],
    needsSourceReview: false,
  };
}
const discrepancy = {
  version: 1, patientId, comparisonId: "fictional-comparison", completedAt: 1,
  documents: [{ id: "note", name: "Fictional clinic note" }, { id: "summary", name: "Fictional discharge summary" }],
  issues: [{
    category: "medications", medicationName: "Fictional medication", requiresHumanVerification: true,
    sources: [source("note", "Fictional medication 5 mg daily", 3), source("summary", "Fictional medication 10 mg daily")],
  }],
};

function setup(initial = []) {
  const saved = new Map(initial);
  const answer = (question, currentPatient = patient) => readNavigatorAnswer(question, currentPatient, (key) => saved.get(key) ?? null);
  const followUp = (question, currentPatient = patient) => readNavigatorFollowUp(question, currentPatient, (key) => saved.get(key) ?? null);
  const render = (question) => renderToStaticMarkup(createElement(NavigatorAnswerPanel, { question, answer: answer(question) }));
  return { saved, answer, followUp, render };
}

test("presents four conversation topics and keeps all original questions as follow-ups", () => {
  const initial = renderToStaticMarkup(createElement(GuidedNavigator, { patient }));
  assert.equal([...initial.matchAll(/<button\b/g)].length, 4);
  for (const { title, followUps } of Object.values(navigatorTopics)) {
    assert.ok(initial.includes(title));
    assert.ok(followUps.length >= 2 && followUps.length <= 3);
  }
  for (const { id, text } of navigatorQuestions) {
    assert.equal(followUpLabel(id), text);
    assert.ok(Object.values(navigatorTopics).some(({ followUps }) => followUps.includes(id)));
    const html = setup().render(id);
    assert.ok(html.includes(text));
    assert.equal([...html.matchAll(/<h2\b/g)].length, 1);
  }
  assert.doesNotMatch(initial, /textarea|type="text"/);
});

test("topics accept their own follow-ups, Back returns one step, and Start Over returns to topics", () => {
  for (const [topic, { followUps }] of Object.entries(navigatorTopics)) {
    const topicStep = nextNavigatorStep(initialNavigatorStep, { kind: "topic", topic });
    assert.deepEqual(topicStep, { screen: "follow-ups", topic });
    for (const question of followUps) {
      const answer = nextNavigatorStep(topicStep, { kind: "follow-up", question });
      assert.deepEqual(answer, { screen: "answer", topic, question });
      assert.deepEqual(nextNavigatorStep(answer, { kind: "back" }), topicStep);
      assert.equal(nextNavigatorStep(answer, { kind: "start-over" }), initialNavigatorStep);
    }
    assert.equal(nextNavigatorStep(topicStep, { kind: "back" }), initialNavigatorStep);
    assert.equal(nextNavigatorStep(topicStep, { kind: "start-over" }), initialNavigatorStep);
  }
  const medications = nextNavigatorStep(initialNavigatorStep, { kind: "topic", topic: "medications" });
  assert.equal(nextNavigatorStep(medications, { kind: "follow-up", question: "resources" }), medications);
});

test("appointment preparation reads MedBridge notes for the current patient without implying a booking", () => {
  const other = { patientId: "DEMO-002", name: "Other fictional patient", age: 32 };
  const { saved, followUp } = setup([
    [appointmentPreparationKey(patientId), '{"date":"2026-12-10","provider":"Fictional clinic","questions":"My private question"}'],
  ]);
  const answer = followUp("preparation");
  assert.deepEqual(answer.items, ["Date you entered: December 10, 2026.", "Clinic or provider you entered: Fictional clinic.", "You have saved questions to review in My Health Summary."]);
  assert.match(answer.summary, /Confirm any appointment details directly/);
  assert.deepEqual(answer.links.map(({ href }) => href), ["/medbridge#medbridge-appointment"]);
  assert.deepEqual(followUp("appointment").links.map(({ href }) => href), ["/medbridge"]);
  assert.deepEqual(followUp("preparation", other).items, []);
  saved.set(appointmentPreparationKey(patientId), '{"date":"2026-12-10","provider":"Updated fictional clinic"}');
  assert.ok(followUp("preparation").items.some((item) => item.includes("Updated fictional clinic")));
});

test("resource and available-information follow-ups use saved barriers and attributed records with no requests", (t) => {
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected request"); });
  const { saved, followUp } = setup([
    [profileKey, '[{"id":"medication-a","name":"Fictional medication"}]'],
    [issuesKey, JSON.stringify(discrepancy)],
    [barrierKey, '[{"id":"insurance","type":"Insurance coverage","situation":"uninsured"}]'],
  ]);
  const before = [...saved];
  assert.match(followUp("resources").summary, /Find Resources under a supported saved barrier/);
  assert.match(followUp("saved-information").items.join(" "), /reported medications.*possible medication differences/);
  assert.match(followUp("record-differences").items[0], /Fictional clinic note \(page 3\).*Human review is required/);
  assert.doesNotMatch(followUp("record-differences").items[0], /5 mg daily|10 mg daily/);
  for (const [id, topic] of Object.entries(navigatorTopics)) {
    for (const question of topic.followUps) {
      const empty = setup().followUp(question);
      assert.ok(empty.summary, id);
      assert.deepEqual(empty.items, []);
      assert.ok(followUp(question).links.every(({ href }) => href.startsWith("/")));
    }
  }
  assert.deepEqual([...saved], before);
  assert.equal(network.mock.callCount(), 0);
});

test("medication answers report saved low and insufficient supply with unverified estimates, plus named discrepancy sources", () => {
  const { saved, render } = setup([
    [profileKey, '[{"id":"medication-a","name":"Fictional medication"}]'],
    [supplyKey, '{"quantity":"14","dailyUse":"2"}'],
    [issuesKey, JSON.stringify(discrepancy)],
  ]);
  const html = render("medications");
  for (const expected of [
    "7 full days", "patient-reported", "unverified", "Fictional clinic note (page 3)",
    "Fictional discharge summary (page number unavailable)", "Human review is required",
    'href="/medsafe"', 'href="/handoff-intelligence#document-comparison"',
  ]) assert.ok(html.includes(expected), expected);
  assert.doesNotMatch(html, /5 mg daily|10 mg daily|change your dose|stop taking/i);
  saved.set(supplyKey, '{"quantity":"1","dailyUse":"2"}');
  assert.match(render("medications"), /0 full days/);
});

test("professional and appointment preparation answers use saved concerns and link to the source tools", () => {
  const { render } = setup([
    [profileKey, '[{"id":"medication-a","name":"Fictional medication"}]'],
    [supplyKey, '{"quantity":"10","dailyUse":"2"}'],
    [issuesKey, JSON.stringify(discrepancy)],
    [barrierKey, '[{"id":"insurance","type":"Insurance coverage","situation":"uninsured"}]'],
  ]);
  const ask = render("ask");
  assert.match(ask, /review my reported supply/);
  assert.match(ask, /differing medication information/);
  assert.match(ask, /healthcare barriers I recorded/);
  assert.match(ask, /\/careroute#careroute-plan-heading/);
  const bring = render("appointment");
  assert.match(bring, /href="\/medbridge"/);
  assert.match(bring, /source records for any possible medication discrepancies/);
  assert.doesNotMatch(ask + bring, /take 5 mg|take 10 mg|appointment scheduled|enrollment is confirmed/i);
});

test("access guidance respects uncertain barriers and treats worked or didn’t work as reported outcomes", () => {
  const { saved, render } = setup([
    [barrierKey, '[{"id":"insurance","type":"Insurance coverage","situation":"uninsured"},{"id":"uncertain","type":"Transportation","situation":"not-sure"}]'],
    [accessKey, '{"status":"did-not-work"}'],
  ]);
  const failed = render("access");
  assert.match(failed, /reentry organization or community navigator/);
  assert.doesNotMatch(failed, /telephone or video appointment/);
  assert.match(failed, /No suggested step is listed for this saved barrier/);
  saved.set(accessKey, '{"status":"worked"}');
  const worked = render("access");
  assert.match(worked, /You reported that the first step worked/);
  assert.doesNotMatch(worked, /services received|verified enrollment|appointment scheduled|reentry organization/i);
});

test("scopes questions to the current patient and gives neutral empty answers without reading the network or saving history", (t) => {
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected request"); });
  const { saved, answer } = setup([
    [profileKey, '[{"id":"medication-a","name":"Fictional medication"}]'],
    [supplyKey, '{"quantity":"14","dailyUse":"2"}'],
    [barrierKey, '[{"id":"insurance","type":"Insurance coverage","situation":"uninsured"}]'],
    [medicationIssuesStorageKey("DEMO-002"), JSON.stringify(discrepancy)],
  ]);
  const before = [...saved];
  const other = { patientId: "DEMO-002", name: "Other fictional patient", age: 32 };
  for (const { id } of navigatorQuestions) assert.deepEqual(answer(id, other).items, []);
  assert.match(answer("medications", other).summary, /currently saved in this browser/);
  assert.match(answer("access", other).summary, /No healthcare access barriers are currently saved/);
  assert.equal(network.mock.callCount(), 0);
  assert.deepEqual([...saved], before);
});

test("Clear Demo Data removes saved Navigator concerns, reported progress, and appointment notes", (t) => {
  const { saved, answer, followUp } = setup([
    [issuesKey, JSON.stringify(discrepancy)],
    [barrierKey, '[{"id":"insurance","type":"Insurance coverage","situation":"uninsured"}]'],
    [accessKey, '{"status":"worked"}'],
    [appointmentPreparationKey(patientId), '{"provider":"Fictional clinic"}'],
  ]);
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  const browser = Object.assign(new EventTarget(), {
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
    if (original) Object.defineProperty(globalThis, "window", original);
    else delete globalThis.window;
  });
  assert.equal(answer("medications").items.length, 1);
  assert.match(followUp("preparation").items[0], /Fictional clinic/);
  assert.match(answer("access").items[0], /reported that the first step worked/);
  assert.equal(requestDemoDataReset(), "cleared");
  assert.deepEqual(answer("medications").items, []);
  assert.deepEqual(answer("access").items, []);
  assert.deepEqual(followUp("preparation").items, []);
});
