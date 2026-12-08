import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import test from "node:test";
import "pdfjs-dist/legacy/build/pdf.worker.mjs";
import { narrativeDemo } from "../data/narrative-demo.ts";
import { compareMedicalDocuments } from "./compare-medical-documents.ts";
import { extractMedicalInformation } from "./extract-medical-information.ts";

const aliases = new Map([
  ["server-only", "data:text/javascript,export%20%7B%7D"],
  ["./openai-config", new URL("./openai-config.ts", import.meta.url).href],
]);
// Next resolves the server marker and workspace aliases at build time.
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    const url = aliases.get(specifier);
    if (url) return { url, shortCircuit: true };
    if (specifier.startsWith("@/src/")) {
      return { url: new URL(`../../${specifier.slice(2)}.ts`, import.meta.url).href, shortCircuit: true };
    }
    if (specifier === "pdfjs-dist") return nextResolve("pdfjs-dist/legacy/build/pdf.mjs", context);
    return nextResolve(specifier, context);
  },
});
const { POST } = await import("../../app/api/openai/extract/route.ts");
const { extractPdfText } = await import("../../app/handoff-intelligence/pdf-text.ts");
hook.deregister();

async function readFixture(name) {
  const url = new URL(`../../fixtures/medical-extraction/${name}`, import.meta.url);
  const file = new File([await readFile(url)], name, { type: "application/pdf" });
  return extractPdfText(file, new AbortController().signal, () => {});
}

const sections = await readFixture("03-unstructured-discharge-note.pdf");
const sourceRequest = {
  confirmed: true,
  documentId: narrativeDemo.documentId,
  sections: sections.map(({ text, pageNumber }) => ({ text, pageNumber })),
};
const expectations = [
  ["conditions", "migraine", "The discharge note records"],
  ["conditions", "gastroesophageal reflux disease", "The discharge note records"],
  ["medications", "omeprazole 20 mg daily", "The fictional team documented"],
  ["medications", "acetaminophen as needed", "The fictional team documented"],
  ["allergies", "rash with penicillin", "The patient reported"],
  ["follow-up", "primary care visit in two weeks", "A primary care visit"],
  ["follow-up", "call to the fictional clinic to confirm the appointment", "A primary care visit"],
];
const expectedItems = expectations.map(([category, text, sentenceStart]) => {
  const page = sections[0].text;
  const start = page.indexOf(sentenceStart);
  return { category, text, sourceText: page.slice(start, page.indexOf(".", start) + 1),
    documentId: narrativeDemo.documentId, pageNumber: 1 };
});

function request(value, headers = {}) {
  return new Request("http://127.0.0.1:3000/api/openai/extract", {
    method: "POST",
    headers: { host: "127.0.0.1:3000", "Content-Type": "application/json", ...headers },
    body: JSON.stringify(value),
  });
}

test("AI narrative route uses only the approved PDF transcript and validates mocked output", async (t) => {
  const environment = { nodeEnv: process.env.NODE_ENV, apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_EXTRACTION_MODEL };
  t.after(() => {
    for (const [name, value] of Object.entries({ NODE_ENV: environment.nodeEnv, OPENAI_API_KEY: environment.apiKey,
      OPENAI_EXTRACTION_MODEL: environment.model })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  process.env.NODE_ENV = "development";
  process.env.OPENAI_API_KEY = "mock-sdk-key";
  delete process.env.OPENAI_EXTRACTION_MODEL;

  const report = t.mock.method(console, "info", () => {});
  const serverDiagnostics = () => {
    const args = report.mock.calls.at(-1).arguments;
    const prefix = "[AI extraction] server ";
    assert.equal(args.length, 1);
    assert.ok(args[0].startsWith(prefix));
    return JSON.parse(args[0].slice(prefix.length));
  };
  let providerOutput;
  const fetch = t.mock.method(globalThis, "fetch", async (input, init) => {
    const outgoing = new Request(input, init);
    assert.equal(outgoing.url, "https://api.openai.com/v1/responses");
    const body = await outgoing.json();
    assert.deepEqual(JSON.parse(body.input), narrativeDemo);
    assert.equal(body.text.format.strict, true);
    assert.equal(body.store, false);
    assert.equal(body.max_output_tokens, 1600);
    if (providerOutput === null) return Response.json({ error: { message: "internal provider detail" } }, { status: 429 });
    return Response.json({
      object: "response", status: "completed",
      output: [{ type: "message", content: [{ type: "output_text",
        text: typeof providerOutput === "string" ? providerOutput : JSON.stringify(providerOutput) }] }],
    });
  });

  await t.test("blocks production, cross-origin, unconfirmed, invalid, and unapproved input before contacting the provider", async () => {
    assert.deepEqual(sourceRequest.sections, narrativeDemo.sections);
    process.env.NODE_ENV = "production";
    assert.equal((await POST(request(sourceRequest))).status, 404);
    process.env.NODE_ENV = "development";
    assert.equal((await POST(request(sourceRequest, { origin: "https://example.invalid" }))).status, 404);
    assert.equal((await POST(request({ ...sourceRequest, confirmed: false }))).status, 400);
    assert.equal((await POST(request({ ...sourceRequest, apiKey: "unexpected-field" }))).status, 400);
    assert.equal((await POST(request({ ...sourceRequest, sections: [{ text: "", pageNumber: 1 }] }))).status, 400);
    assert.equal((await POST(request({ ...sourceRequest, sections: [{ text: "x".repeat(5_000), pageNumber: 1 }] }))).status, 413);
    assert.equal((await POST(request({ ...sourceRequest, sections: [{ text: sections[0].text + " Extra details.", pageNumber: 1 }] }))).status, 422);
    assert.equal((await POST(request({ ...sourceRequest, documentId: "different-document" }))).status, 422);
    assert.equal(fetch.mock.callCount(), 0);
    assert.equal(report.mock.callCount(), 0);
  });

  await t.test("returns exactly the seven expected evidence-linked findings and rejects invalid candidates", async () => {
    providerOutput = { items: [
      ...expectedItems,
      { ...expectedItems[0], text: "pneumonia" },
      { ...expectedItems[2], text: "omeprazole 40 mg daily" },
      { ...expectedItems[3], text: "acetaminophen 500 mg as needed" },
      { ...expectedItems[0], sourceText: "This fabricated quote says migraine." },
      { ...expectedItems[1], documentId: "different-document" },
      { ...expectedItems[2], pageNumber: 2 },
      { ...expectedItems[0], category: "synthetic-unrecognized-category" },
      { ...expectedItems[4], category: "conditions" },
      { ...expectedItems[4] },
    ] };
    const result = await POST(request(sourceRequest));
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("cache-control"), "no-store");
    assert.deepEqual(await result.json(), { items: expectedItems.map((item) => ({
      ...item, method: "AI-assisted", humanVerified: false, requiresHumanVerification: true,
    })), needsReview: [] });
    assert.equal(fetch.mock.callCount(), 1);
    assert.deepEqual(serverDiagnostics(), {
      stage: "validated", returnedByAi: 16, acceptedByValidation: 8, rejectedByValidation: 8, needsHumanReview: 0,
      duplicatesDropped: 1, quotationsRestored: 0, passedToUi: 7,
      followUp: { returnedByAi: 2, acceptedByValidation: 2, passedToUi: 2 },
      rejectionReasons: {
        conditions: { "value-mismatch": 1, "quotation-not-found": 1, "document-mismatch": 1, "category-evidence-mismatch": 1 },
        medications: { "value-mismatch": 2, "invalid-page": 1 },
        unknown: { "invalid-category": 1 },
      },
    });
  });

  await t.test("restores the original PDF line breaks and returns all seven findings", async () => {
    providerOutput = { items: expectedItems.map((item) => ({ ...item, sourceText: item.sourceText.replace(/\n/g, " ") })) };
    const { items } = await (await POST(request(sourceRequest))).json();
    assert.deepEqual(items, expectedItems.map((item) => ({
      ...item, method: "AI-assisted", humanVerified: false, requiresHumanVerification: true,
    })));
    assert.deepEqual(serverDiagnostics(), {
      stage: "validated", returnedByAi: 7, acceptedByValidation: 7, rejectedByValidation: 0, needsHumanReview: 0,
      duplicatesDropped: 0, quotationsRestored: 6, passedToUi: 7,
      followUp: { returnedByAi: 2, acceptedByValidation: 2, passedToUi: 2 }, rejectionReasons: {},
    });
  });

  await t.test("restoring whitespace does not make unsupported values acceptable", async () => {
    providerOutput = { items: [
      { ...expectedItems[0], text: "pneumonia", sourceText: expectedItems[0].sourceText.replace(/\n/g, " ") },
      { ...expectedItems[2], text: "omeprazole 40 mg daily", sourceText: expectedItems[2].sourceText.replace(/\n/g, " ") },
    ] };
    const { items } = await (await POST(request(sourceRequest))).json();
    assert.deepEqual(items, []);
    assert.deepEqual(serverDiagnostics().rejectionReasons, { conditions: { "value-mismatch": 1 }, medications: { "value-mismatch": 1 } });
  });

  await t.test("exact quotations support case and spacing variants under the current value rule", async () => {
    providerOutput = { items: expectedItems.map((item) => ({ ...item, text: item.text.toUpperCase().replace(/ /g, "  ") })) };
    const { items } = await (await POST(request(sourceRequest))).json();
    assert.equal(items.length, 7);
    assert.equal(serverDiagnostics().rejectedByValidation, 0);
  });

  await t.test("unreviewed medication wording and condition qualifiers remain outside the fixture allowlist", async () => {
    providerOutput = { items: [
      { ...expectedItems[0], text: "active migraine" },
      { ...expectedItems[2], text: "20 mg omeprazole daily" },
      { ...expectedItems[3], text: "as-needed acetaminophen" },
    ] };
    const { items } = await (await POST(request(sourceRequest))).json();
    assert.deepEqual(items, []);
    assert.deepEqual(serverDiagnostics().rejectionReasons, {
      conditions: { "value-mismatch": 1 }, medications: { "value-mismatch": 2 },
    });
  });

  const followUpItems = expectedItems.filter(({ category }) => category === "follow-up");
  const [visit, call] = followUpItems;
  const otherItems = expectedItems.filter(({ category }) => category !== "follow-up");

  await t.test("both follow-ups pass independently and together with the same exact source sentence", async () => {
    assert.equal(visit.sourceText, call.sourceText);
    for (const items of [[visit], [call], followUpItems]) {
      providerOutput = { items };
      const response = await POST(request(sourceRequest));
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { items: items.map((item) => ({
        ...item, method: "AI-assisted", humanVerified: false, requiresHumanVerification: true,
      })), needsReview: [] });
      assert.deepEqual(serverDiagnostics().followUp, {
        returnedByAi: items.length, acceptedByValidation: items.length, passedToUi: items.length,
      });
      assert.deepEqual(serverDiagnostics().rejectionReasons, {});
    }
  });

  await t.test("reports model omission when only the five non-follow-up items are returned", async () => {
    providerOutput = { items: otherItems };
    const { items } = await (await POST(request(sourceRequest))).json();
    assert.equal(items.length, 5);
    assert.deepEqual(serverDiagnostics(), {
      stage: "validated", returnedByAi: 5, acceptedByValidation: 5, rejectedByValidation: 0, needsHumanReview: 0,
      duplicatesDropped: 0, quotationsRestored: 0, passedToUi: 5,
      followUp: { returnedByAi: 0, acceptedByValidation: 0, passedToUi: 0 }, rejectionReasons: {},
    });
  });

  await t.test("recognizes documented history and both follow-up actions with different wording", async () => {
    const variants = new Map([
      ["gastroesophageal reflux disease", "History of GERD"],
      [visit.text, "In 14 days, see your PCP"],
      [call.text, "Confirm the appointment with the clinic by phone"],
    ]);
    providerOutput = { items: expectedItems.map((item) => {
      const value = variants.get(item.text);
      return value ? { ...item, text: value, sourceText: item.sourceText.replace(/\n/g, " ") } : item;
    }) };
    const { items, needsReview } = await (await POST(request(sourceRequest))).json();
    assert.deepEqual(items, expectedItems.map((item) => ({
      ...item, method: "AI-assisted", humanVerified: false, requiresHumanVerification: true,
    })));
    assert.deepEqual(needsReview, []);
    assert.deepEqual(serverDiagnostics(), {
      stage: "validated", returnedByAi: 7, acceptedByValidation: 7, rejectedByValidation: 0, needsHumanReview: 0,
      duplicatesDropped: 0, quotationsRestored: 3, passedToUi: 7,
      followUp: { returnedByAi: 2, acceptedByValidation: 2, passedToUi: 2 }, rejectionReasons: {},
    });
  });

  await t.test("keeps uncertain or incomplete interpretations separate and requires genuine cited evidence", async () => {
    const proposed = [
      [{ ...expectedItems[0], text: "possible migraine" }, "uncertain-interpretation"],
      [{ ...visit, text: "follow-up appointment with primary care" }, "incomplete-interpretation"],
      [{ ...call, text: "contact the clinic for appointment confirmation" }, "incomplete-interpretation"],
      [{ ...expectedItems[2], text: "omeprazole" }, "incomplete-interpretation"],
    ];
    providerOutput = { items: [
      expectedItems[4],
      ...proposed.map(([item]) => ({ ...item, sourceText: item.sourceText.replace(/\n/g, " ") })),
      { ...visit, text: "follow up with primary care", pageNumber: 2 },
      { ...visit, text: "follow up with primary care", sourceText: "Fabricated follow-up evidence." },
      { ...expectedItems[0], text: "possible pneumonia" },
      { ...call, text: "contact the clinic in 3 weeks" },
    ] };
    const { items, needsReview } = await (await POST(request(sourceRequest))).json();
    const verification = { method: "AI-assisted", humanVerified: false, requiresHumanVerification: true };
    assert.deepEqual(items, [{ ...expectedItems[4], ...verification }]);
    assert.deepEqual(needsReview, proposed.map(([{ text, ...item }, reason]) => ({ ...item, proposedValue: text, reason, ...verification })));
    assert.deepEqual(serverDiagnostics(), {
      stage: "validated", returnedByAi: 9, acceptedByValidation: 1, rejectedByValidation: 4, needsHumanReview: 4,
      duplicatesDropped: 0, quotationsRestored: 4, passedToUi: 1,
      followUp: { returnedByAi: 5, acceptedByValidation: 0, passedToUi: 0 },
      rejectionReasons: { "follow-up": { "invalid-page": 1, "quotation-not-found": 1, "value-mismatch": 1 }, conditions: { "value-mismatch": 1 } },
    });
  });

  await t.test("deduplicates reviewed equivalent values while keeping both follow-up actions", async () => {
    providerOutput = { items: [
      ...followUpItems,
      { ...visit, text: "primary care visit in 2 weeks" },
      { ...visit, text: "follow up with primary care in two weeks" },
      { ...call, text: "call the fictional clinic to confirm appointment" },
    ] };
    const { items } = await (await POST(request(sourceRequest))).json();
    assert.deepEqual(items.map(({ text }) => text), [visit.text, call.text]);
    assert.deepEqual(serverDiagnostics().followUp, { returnedByAi: 5, acceptedByValidation: 5, passedToUi: 2 });
    assert.equal(serverDiagnostics().duplicatesDropped, 3);
  });

  await t.test("rejects different timeframes, actions, destinations, unsupported expansions and fabricated evidence", async () => {
    const reflux = expectedItems[1];
    const medication = expectedItems[2];
    providerOutput = { items: [
      { ...visit, text: "follow up with primary care in 3 weeks" },
      { ...visit, text: "follow-up with primary care within 2 weeks" },
      { ...visit, text: "call primary care in two weeks" },
      { ...visit, text: "follow up with a gastroenterologist in two weeks" },
      { ...visit, text: "follow up with primary care in 2 weeks", pageNumber: 2 },
      { ...call, text: "call the pharmacy to confirm the appointment" },
      { ...call, text: "call the fictional clinic to confirm the appointment in two weeks" },
      { ...reflux, text: "GERD with esophagitis" },
      { ...reflux, text: "GERD resolved with omeprazole" },
      { ...reflux, text: "GERD", sourceText: medication.sourceText },
      { ...reflux, text: "GERD", sourceText: "The patient was diagnosed with gastroesophageal reflux disease." },
      { ...reflux, text: "GERD", documentId: "different-document" },
      { ...medication, text: "omeprazole 40 mg daily" },
      { ...medication, text: "omeprazole 20 mg twice daily" },
      { ...medication, text: "pantoprazole 20 mg daily" },
    ] };
    assert.deepEqual(await (await POST(request(sourceRequest))).json(), { items: [], needsReview: [] });
    assert.deepEqual(serverDiagnostics().rejectionReasons, {
      "follow-up": { "value-mismatch": 6, "invalid-page": 1 },
      conditions: { "value-mismatch": 2, "category-evidence-mismatch": 1, "quotation-not-found": 1, "document-mismatch": 1 },
      medications: { "value-mismatch": 3 },
    });
  });

  await t.test("rejects shortened context and a combined follow-up item while preserving an independent finding", async () => {
    providerOutput = { items: [
      visit,
      { ...call, sourceText: call.text },
      { ...visit, text: `${visit.text} and a ${call.text}` },
    ] };
    const { items } = await (await POST(request(sourceRequest))).json();
    assert.deepEqual(items.map(({ text }) => text), [visit.text]);
    assert.deepEqual(serverDiagnostics().followUp, { returnedByAi: 3, acceptedByValidation: 1, passedToUi: 1 });
    assert.deepEqual(serverDiagnostics().rejectionReasons, {
      "follow-up": { "unapproved-quotation-span": 1, "value-mismatch": 1 },
    });
  });

  await t.test("distinguishes an exact but incomplete excerpt from an invalid item shape", async () => {
    providerOutput = { items: [
      { ...expectedItems[0], sourceText: "migraine" },
      { ...expectedItems[0], pageNumber: "1" },
    ] };
    const { items } = await (await POST(request(sourceRequest))).json();
    assert.deepEqual(items, []);
    assert.deepEqual(serverDiagnostics().rejectionReasons, {
      conditions: { "unapproved-quotation-span": 1, "invalid-item-shape": 1 },
    });
  });

  await t.test("distinguishes malformed JSON, schema failures, and provider failures", async () => {
    for (const [output, stage] of [["{", "invalid-json"], [{ items: "invalid" }, "invalid-output"], [null, "provider-request-failed"]]) {
      providerOutput = output;
      const result = await POST(request(sourceRequest));
      assert.equal(result.status, 502);
      assert.deepEqual(await result.json(), { error: "ai_unavailable" });
      assert.equal(serverDiagnostics().stage, stage);
      assert.equal(serverDiagnostics().passedToUi, 0);
    }
  });
});

test("existing rule-based extraction and comparison use the synthetic PDFs independently of AI", async () => {
  const first = { id: "first", name: "Structured discharge", items: extractMedicalInformation("first",
    await readFixture("01-structured-discharge-summary.pdf")) };
  const second = { id: "second", name: "Abbreviated note", items: extractMedicalInformation("second",
    await readFixture("02-abbreviated-clinical-note.pdf")) };
  assert.equal(new Set(first.items.map(({ category }) => category)).size, 4);
  assert.equal(new Set(second.items.map(({ category }) => category)).size, 4);
  const { findings } = compareMedicalDocuments(first, second);
  assert.ok(findings.length > 0);
  for (const { document1, document2 } of findings) {
    for (const document of [document1, document2]) {
      assert.ok(document.items.every(({ documentId, sourceText, pageNumber }) =>
        documentId === document.documentId && sourceText.length > 0 && pageNumber === 1));
    }
  }
});
