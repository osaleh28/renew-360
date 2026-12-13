import assert from "node:assert/strict";
import test from "node:test";
import { sampleLibraryDocuments } from "../../app/records/record-library.ts";
import { analyzeRecords } from "./record-analysis.ts";
import { askStethy, stethyGreeting, stethyPages } from "./stethy-guide.ts";

const analysis = analyzeRecords(sampleLibraryDocuments(1000));

test("Stethy greets the person and explains the page they are on", () => {
  const first = stethyGreeting("discrepancies", true);
  assert.match(first.lines[0], /I'm Stethy/);
  assert.match(first.lines.join(" "), /This is My Discrepancies/);
  const later = stethyGreeting("visit-prep", false);
  assert.doesNotMatch(later.lines.join(" "), /I'm Stethy/);
  assert.match(later.lines[0], /This is Doctor Visit Prep/);
  assert.match(askStethy("What is this page?", analysis, "medbridge").lines[0], /Health Passport/);
});

test("Stethy helps people find their way, with a link and a sidebar highlight", () => {
  const upload = askStethy("How do I upload my papers?", analysis);
  assert.match(upload.lines.join(" "), /Read all and add to my records/);
  assert.deepEqual(upload.links, [{ label: "Take me to My Documents", href: "/handoff-intelligence" }]);
  assert.equal(upload.highlight, "/handoff-intelligence");

  const resolve = askStethy("How do I mark a discrepancy resolved?", analysis);
  assert.match(resolve.lines.join(" "), /short note/);
  assert.equal(resolve.highlight, "/discrepancies");

  assert.equal(askStethy("Take me to my discrepancies", analysis).links[0].href, "/discrepancies");
  assert.equal(askStethy("Where can I print something for my doctor?", analysis).highlight, "/medbridge");
  assert.equal(askStethy("How do I remove a record?", analysis).highlight, "/handoff-intelligence");
  assert.match(askStethy("How do I log out?", analysis).lines[0], /Log out/);
  for (const page of stethyPages) assert.ok(page.tip && page.what, page.title);
});

test("questions about the person's records and medical words still come from Ask RENEW", () => {
  assert.match(askStethy("What medications am I taking?", analysis).lines[0], /most recent medication list/);
  assert.match(askStethy("Where is my next appointment?", analysis).lines.join(" "), /appointment|follow-up/i);
  assert.match(askStethy("What questions should I ask my doctor?", analysis).lines[0], /Questions based on your records/);
  const htn = askStethy('What does "HTN" mean?', analysis);
  assert.equal(htn.lines[1], "Hypertension means high blood pressure.");
  assert.ok(htn.sources.length > 0);
  assert.match(askStethy("hi", analysis).lines[0], /Hi there/);
  assert.match(askStethy("What can you do?", analysis).lines[0], /I'm Stethy/);
});

test("Stethy does not diagnose or recommend treatment, and points to 911 in an emergency", () => {
  for (const question of ["What should I take if I have high cholesterol?", "Should I stop taking lisinopril?", "How do I lower my blood pressure?",
    "Is my A1c bad?", "What's wrong with me?", "Can I take Tylenol with my meds?", "I have a headache, what should I do?"]) {
    const answer = askStethy(question, analysis);
    assert.equal(answer.safety, "medical-advice", question);
    assert.equal(answer.lines[0], "RENEW 360 does not help diagnose or treat conditions. Please ask your healthcare provider.");
    assert.match(answer.lines.join(" "), /call 911/);
    assert.equal(answer.links[0].href, "/visit-prep");
  }
  for (const question of ["I'm having chest pain", "my friend overdosed", "I can't breathe"]) {
    const answer = askStethy(question, analysis);
    assert.equal(answer.safety, "emergency", question);
    assert.equal(answer.lines[0], "If this is an emergency, call 911 now.");
  }
  assert.match(askStethy("my friend overdosed", analysis).lines.join(" "), /naloxone/);
  assert.match(askStethy("I want to die", analysis).lines.join(" "), /988/);
  // Definitions and questions about the records are still answered.
  for (const question of ["What is a heart attack?", "What is cholesterol?", "What is an overdose?", "Did I ever have a stroke?",
    "What is my lisinopril dose?", "Do I have any allergies?", "What questions should I ask my doctor?"]) {
    assert.equal(askStethy(question, analysis).safety, undefined, question);
  }
});

test("asking to compare documents points to My Discrepancies, not the removed two-document comparison", () => {
  const answer = askStethy("How do I compare two documents?", analysis, "dashboard");
  assert.match(answer.lines.join(" "), /My Discrepancies/);
  assert.doesNotMatch(answer.lines.join(" "), /Document Comparison|Compare Documents/);
  assert.equal(answer.links?.[0]?.href, "/discrepancies");
});
