import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import "pdfjs-dist/legacy/build/pdf.worker.mjs";
import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { narrativeDemo } from "../data/narrative-demo.ts";
import { compareMedicalDocuments } from "./compare-medical-documents.ts";
import { extractMedicalInformation } from "./extract-medical-information.ts";
import { chunkMedicalDocument, maxExtractionChunkBytes } from "./medical-document-chunks.ts";
import { getUnifiedDocumentSummary } from "../../app/handoff-intelligence/unified-summary-data.ts";
import { readAiAnalysisResponse } from "../../app/handoff-intelligence/ai-analysis-state.ts";

const summaryUrl = new URL("../../app/handoff-intelligence/unified-medical-summary.tsx", import.meta.url);
const aliases = new Map([
  ["server-only", "data:text/javascript,export%20%7B%7D"],
  ["./openai-config", new URL("./openai-config.ts", import.meta.url).href],
  ["./unified-summary-data", new URL("./unified-summary-data.ts", summaryUrl).href],
  ["./ai-read-progress", new URL("./ai-read-progress.tsx", summaryUrl).href],
]);
const transpiledComponents = new Set([summaryUrl.href, new URL("./ai-read-progress.tsx", summaryUrl).href]);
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
  load(url, context, nextLoad) {
    if (!transpiledComponents.has(url)) return nextLoad(url, context);
    const { outputText: source } = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
    });
    return { format: "module", source, shortCircuit: true };
  },
});
const { POST } = await import("../../app/api/openai/extract/route.ts");
const { extractPdfText } = await import("../../app/handoff-intelligence/pdf-text.ts");
const { excludeDischargeEditorialCallouts } = await import("../../app/handoff-intelligence/pdf-editorial-callouts.ts");
const { UnifiedMedicalSummary } = await import(summaryUrl.href);
hook.deregister();

test("discharge callout geometry excludes the clipped editorial text without removing the table or arrow target", () => {
  const calloutOutline = [0, 2, 1, 1, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 1, 4]
    .flatMap((op) => [op, ...Array(op === 2 ? 6 : op === 4 ? 0 : 2).fill(0)]);
  const operators = {
    fnArray: [OPS.constructPath, OPS.eoClip, OPS.constructPath, OPS.constructPath, OPS.eoClip, OPS.constructPath],
    argsArray: [
      [OPS.stroke, [calloutOutline], [100, 50, 250, 160]], [], [OPS.endPath, [], [145, 60, 245, 150]],
      [OPS.stroke, [[0, 0, 0, 1, 0, 0, 4]], [250, 50, 450, 160]], [], [OPS.endPath, [], [255, 55, 445, 155]],
    ],
  };
  const item = (str, x) => ({ str, width: 40, transform: [1, 0, 0, 1, x, 90] });
  const clinical = item("Synthetic clinical text", 103);
  const editorial = item("Synthetic editorial guidance", 153);
  const table = item("Synthetic table value", 270);
  assert.deepEqual(excludeDischargeEditorialCallouts([clinical, editorial, table], operators), [clinical, table]);
});

async function readFixture(name) {
  const url = new URL(`../../fixtures/medical-extraction/${name}`, import.meta.url);
  const file = new File([await readFile(url)], name, { type: "application/pdf" });
  return extractPdfText(file, new AbortController().signal, () => {});
}

const sections = await readFixture("03-unstructured-discharge-note.pdf");
const sourceRequest = {
  confirmed: true,
  synthetic: true,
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

test("chunking preserves wrapped sentences, exact whitespace, and page references", () => {
  const quotation = "The synthetic note records a medication\r\nwith its original timing.";
  const text = `${"Routine synthetic observation. ".repeat(195)}${quotation} ${"Other synthetic text. ".repeat(80)}`;
  const document = { documentId: "synthetic-chunk-boundaries", sections: [{ pageNumber: 4, text }] };
  const chunks = chunkMedicalDocument(document);
  assert.ok(chunks.length > 1);
  assert.equal(chunks.flatMap(({ sections }) => sections).map(({ text }) => text).join(""), text);
  assert.equal(chunks.filter(({ sections }) => sections.some(({ text }) => text.includes(quotation))).length, 1);
  for (const chunk of chunks) {
    assert.equal(chunk.documentId, document.documentId);
    assert.ok(chunk.sections.every(({ pageNumber }) => pageNumber === 4));
    assert.ok(Buffer.byteLength(JSON.stringify(chunk)) <= maxExtractionChunkBytes);
  }

  const oversizedSentence = "A synthetic sequence of words 🙂 ".repeat(300).trimEnd() + ".";
  const oversized = chunkMedicalDocument({ ...document, sections: [{ pageNumber: 4, text: oversizedSentence }] });
  const fragments = oversized.flatMap(({ sections }) => sections);
  assert.equal(fragments.map(({ text }) => text).join(""), oversizedSentence);
  assert.ok(oversized.every((chunk) => Buffer.byteLength(JSON.stringify(chunk)) <= maxExtractionChunkBytes));
  assert.ok(fragments.every(({ text }) => !/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/.test(text)));
});

test("AI extraction accepts confirmed synthetic PDFs and validates mocked output", async (t) => {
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
  let expectedDocument = narrativeDemo;
  let expectedChunks;
  const fetch = t.mock.method(globalThis, "fetch", async (input, init) => {
    const outgoing = new Request(input, init);
    assert.equal(outgoing.url, "https://api.openai.com/v1/responses");
    const body = await outgoing.json();
    const submitted = JSON.parse(body.input);
    assert.deepEqual(submitted, expectedChunks?.shift() ?? expectedDocument);
    assert.equal(body.text.format.strict, true);
    assert.equal(body.text.format.schema.properties.items.maxItems, 16);
    assert.equal(body.store, false);
    assert.equal(body.max_output_tokens, 1600);
    const output = typeof providerOutput === "function" ? providerOutput(submitted) : providerOutput;
    if (output === null) return Response.json({ error: { message: "internal provider detail" } }, { status: 429 });
    return Response.json({
      object: "response", status: "completed",
      output: [{ type: "message", content: [{ type: "output_text",
        text: typeof output === "string" ? output : JSON.stringify(output) }] }],
    });
  });

  await t.test("blocks other sites, cross-origin, unconfirmed, and malformed input before contacting the provider", async () => {
    assert.deepEqual(sourceRequest.sections, narrativeDemo.sections);
    process.env.NODE_ENV = "production";
    assert.equal((await POST(request(sourceRequest))).status, 403, "the live site refuses requests that don't come from its own pages");
    assert.equal((await POST(request(sourceRequest, { origin: "https://example.invalid" }))).status, 403);
    process.env.NODE_ENV = "development";
    assert.equal((await POST(request(sourceRequest, { origin: "https://example.invalid" }))).status, 403);
    assert.equal((await POST(request({ ...sourceRequest, confirmed: false }))).status, 400);
    assert.equal((await POST(request({ ...sourceRequest, synthetic: false }))).status, 400);
    assert.equal((await POST(request({ ...sourceRequest, synthetic: undefined }))).status, 400);
    assert.equal((await POST(request({ ...sourceRequest, apiKey: "unexpected-field" }))).status, 400);
    assert.equal((await POST(request({ ...sourceRequest, sections: [{ text: "", pageNumber: 1 }] }))).status, 400);
    assert.equal((await POST(request({ ...sourceRequest, sections: [{ text: "x".repeat(33_000), pageNumber: 1 }] }))).status, 413);
    assert.equal((await POST(request({ ...sourceRequest, sections: [...sourceRequest.sections, ...sourceRequest.sections] }))).status, 400);
    assert.equal((await POST(request({ ...sourceRequest, documentId: "invalid ID" }))).status, 400);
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

  await t.test("handles structured and abbreviated fixture text with independent document and page references", async () => {
    for (const [name, id, pageNumber, target] of [
      ["01-structured-discharge-summary.pdf", "synthetic-structured", 2, "Amlodipine 5 mg once daily"],
      ["02-abbreviated-clinical-note.pdf", "synthetic-abbreviated", 1, "cetirizine 10 mg as needed"],
    ]) {
      const [page] = await readFixture(name);
      const sourceText = page.text.split("\n").find((line) => line.includes(target));
      expectedDocument = { documentId: id, sections: pageNumber === 2
        ? [{ pageNumber: 1, text: "Synthetic cover page." }, { pageNumber, text: page.text }]
        : [{ pageNumber, text: page.text }] };
      const finding = { category: "medications", text: target, sourceText, documentId: id, pageNumber };
      providerOutput = { items: [
        finding,
        { ...finding, text: target.replace(/\d+ mg/, "999 mg") },
        { ...finding, documentId: "another-document" },
        { ...finding, pageNumber: pageNumber === 1 ? 2 : 1 },
        { ...finding, sourceText: "Invented supporting text." },
      ] };
      const result = await POST(request({ confirmed: true, synthetic: true, ...expectedDocument }));
      assert.equal(result.status, 200);
      const { items, needsReview } = await result.json();
      const expected = { ...finding, method: "AI-assisted", humanVerified: false, requiresHumanVerification: true };
      assert.deepEqual(items, [expected]);
      assert.deepEqual(needsReview, []);
      assert.equal(serverDiagnostics().rejectedByValidation, 4);
    }
  });

  await t.test("abbreviated fixture accepts independent list entries and the exact NKDA statement", async () => {
    const [page] = await readFixture("02-abbreviated-clinical-note.pdf");
    const documentId = "abbreviated-list-diagnostic";
    expectedDocument = { documentId, sections: [{ pageNumber: page.pageNumber, text: page.text }] };
    const items = [
      ["conditions", "Asthma", "PMH: Asthma; seasonal allergic rhinitis."],
      ["conditions", "Seasonal allergic rhinitis", "PMH: Asthma; seasonal allergic rhinitis."],
      ["medications", "Budesonide inhaler", "Meds: Budesonide inhaler; cetirizine 10 mg as needed."],
      ["medications", "Cetirizine 10 mg as needed", "Meds: Budesonide inhaler; cetirizine 10 mg as needed."],
      ["allergies", "NKDA", "Allergies: NKDA"],
    ].map(([category, text, sourceText]) => ({ category, text, sourceText, documentId, pageNumber: page.pageNumber }));
    const [condition, , medication, cetirizine, allergy] = items;
    const fixtureRequest = () => request({ confirmed: true, synthetic: true, ...expectedDocument });
    providerOutput = { items: [
      ...items,
      { ...allergy, text: "NKA" },
      { ...allergy, text: "No Known Allergies" },
      { ...condition, text: "Pneumonia" },
      { ...condition, category: "medications" },
      { ...medication, sourceText: "Meds: Budesonide 20 mg." },
      { ...cetirizine, text: "Cetirizine 20 mg as needed" },
      { ...cetirizine, text: "Cetirizine 10 mg daily" },
      { ...allergy, pageNumber: page.pageNumber + 1 },
    ] };
    const response = await POST(fixtureRequest());
    assert.equal(response.status, 200);
    const verification = { method: "AI-assisted", humanVerified: false, requiresHumanVerification: true };
    assert.deepEqual(await response.json(), { items: items.map((item) => ({
      ...item, ...verification, text: item.category === "allergies" ? "No Known Drug Allergies" : item.text,
    })), needsReview: [] });
    assert.equal(serverDiagnostics().rejectedByValidation, 8);

    providerOutput = { items: [{ ...allergy, text: "No Known Drug Allergies", sourceText: "NKDA" }] };
    const shortQuote = await POST(fixtureRequest());
    assert.deepEqual(await shortQuote.json(), {
      items: [{ ...allergy, ...verification, text: "No Known Drug Allergies", sourceText: "NKDA" }], needsReview: [],
    });
  });

  await t.test("keeps findings whose quote wrongly starts with the section heading from the line above", async () => {
    const text = "Release health summary\nPast Medical History:\n- Opioid use disorder\n- Hypertension\n" +
      "Discharge Medications:\n- Lisinopril 20 mg once daily\nDrug Allergies:\n- Penicillin (hives)";
    expectedDocument = { documentId: "synthetic-headed-list", sections: [{ text, pageNumber: 1 }] };
    const finding = (category, value, heading) => ({ category, text: value, sourceText: `${heading}:\n- ${value}`,
      documentId: expectedDocument.documentId, pageNumber: 1 });
    providerOutput = { items: [
      finding("conditions", "Opioid use disorder", "Past Medical History"),
      finding("conditions", "Hypertension", "Past Medical History"),
      finding("medications", "Lisinopril 20 mg once daily", "Discharge Medications"),
      finding("allergies", "Penicillin (hives)", "Drug Allergies"),
      { ...finding("conditions", "Asthma", "Past Medical History") },
    ] };
    const response = await POST(request({ confirmed: true, synthetic: true, ...expectedDocument }));
    assert.equal(response.status, 200);
    const { items } = await response.json();
    assert.deepEqual(items.map(({ text: value, sourceText }) => [value, sourceText]), [
      ["Opioid use disorder", "- Opioid use disorder"],
      ["Hypertension", "- Hypertension"],
      ["Lisinopril 20 mg once daily", "- Lisinopril 20 mg once daily"],
      ["Penicillin (hives)", "- Penicillin (hives)"],
    ], "the heading is dropped from each quote; an invented item is still rejected");
  });

  await t.test("accepts an unfamiliar unpaged narrative without borrowing verification from the known fixture", async () => {
    const text = "The note mentions an itchy rash after adhesive tape.";
    expectedDocument = { documentId: "synthetic-unpaged", sections: [{ text }] };
    providerOutput = { items: [
      { category: "allergies", text: "itchy rash after adhesive tape", sourceText: text, documentId: expectedDocument.documentId, pageNumber: null },
      { category: "conditions", text: "migraine", sourceText: text, documentId: expectedDocument.documentId, pageNumber: null },
    ] };
    const response = await POST(request({ confirmed: true, synthetic: true, ...expectedDocument }));
    assert.equal(response.status, 200);
    const { items, needsReview } = await response.json();
    assert.deepEqual(items, []);
    assert.equal(needsReview.length, 1);
    assert.equal(needsReview[0].sourceText, text);
    assert.equal(needsReview[0].pageNumber, undefined);
    assert.equal(serverDiagnostics().rejectedByValidation, 1);
  });

  await t.test("structured fixture accepts both conditions and the explicit drug-allergy statement with full list-entry citations", async (t) => {
    const [page] = await readFixture("01-structured-discharge-summary.pdf");
    const documentId = "structured-diagnostic";
    expectedDocument = { documentId, sections: [{ pageNumber: page.pageNumber, text: page.text }] };
    const findings = extractMedicalInformation(documentId, [page]).map(({ category, text, sourceText, pageNumber }) =>
      ({ category, text, sourceText, pageNumber, documentId }));
    const fixtureRequest = () => request({ confirmed: true, synthetic: true, ...expectedDocument });
    assert.equal(findings.length, 6);
    assert.deepEqual(findings.filter(({ category }) => category === "conditions").map(({ text }) => text), ["Hypertension", "Hypothyroidism"]);
    assert.deepEqual(findings.filter(({ category }) => category === "allergies").map(({ text }) => text), ["No Known Drug Allergies"]);

    providerOutput = { items: findings };
    const response = await POST(fixtureRequest());
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { items: findings.map((item) => ({
      ...item, method: "AI-assisted", humanVerified: false, requiresHumanVerification: true,
    })), needsReview: [] });
    assert.equal(serverDiagnostics().passedToUi, 6);

    await t.test("shortened list citations and added punctuation reproduce the live rejection counts", async () => {
      // Representative model output. The live diagnostic did not retain the submitted quotations.
      providerOutput = { items: findings.map((item) => {
        if (item.text === "Hypothyroidism") return { ...item, sourceText: `${item.text}.` };
        if (item.category === "conditions" || item.category === "allergies") return { ...item, sourceText: item.text };
        return item;
      }) };
      const result = await POST(fixtureRequest());
      assert.equal(result.status, 200);
      const { items, needsReview } = await result.json();
      assert.deepEqual(items.map(({ category }) => category), ["medications", "medications", "follow-up"]);
      assert.deepEqual(needsReview, []);
      const report = serverDiagnostics();
      assert.equal(report.returnedByAi, 6);
      assert.equal(report.rejectedByValidation, 3);
      assert.equal(report.passedToUi, 3);
      assert.deepEqual(report.rejectionReasons, {
        conditions: { "unsupported-finding": 1, "quotation-not-found": 1 },
        allergies: { "unsupported-finding": 1 },
      });
    });
  });

  await t.test("H&P layout separates documented items from examples, denials, and adverse effects", async () => {
    const history = "Hepatitis C (documented at a synthetic\r\nvisit),\r\nHypertension (previously documented).";
    const medications = "Guanfacine, Furosemide,\nSpironolactone.";
    const adverse = "Reports myalgia and dry mouth after a diuretic.";
    const pageText = [
      "Past Medical History",
      "Childhood and Adult Illnesses (examples: tuberculosis,",
      "cancer, diabetes, asthma)",
      history,
      "No history of tuberculosis, cancer,\nDiabetes, or asthma.",
      "Reports occasional headache.",
      "Previous Hospitalizations/Surgery/Trauma",
      "Appendectomy documented in a previous visit.",
      "Medications (include prescriptions and supplements)",
      medications,
      "Uses a daily multivitamin. Denies herbal supplement use.",
      "Medication Allergies/Adverse Reactions",
      `No known drug allergies. ${adverse}`,
      "Differential Diagnoses",
      "Possible pneumonia.",
    ].join("\n");
    const documentId = "synthetic-history-physical";
    expectedDocument = { documentId, sections: Array.from({ length: 7 }, (_, index) => ({
      pageNumber: index + 1, text: index === 0 ? pageText : "Synthetic examination page.",
    })) };
    const expected = [
      ["conditions", "Hepatitis C", history], ["conditions", "Hypertension", history],
      ["medications", "Guanfacine", medications], ["medications", "Furosemide", medications],
      ["medications", "Spironolactone", medications], ["medications", "daily multivitamin", "Uses a daily multivitamin."],
      ["allergies", "No known drug allergies", "No known drug allergies."],
    ];
    const ruleBased = extractMedicalInformation(documentId, [{ method: "Selectable text", pageNumber: 1, text: pageText }]);
    assert.deepEqual(ruleBased.map(({ category, text }) => [category, text.toLowerCase()]),
      expected.map(([category, text]) => [category, text.toLowerCase()]));
    assert.ok(ruleBased[0].sourceText.includes("\r\n"));
    for (const item of ruleBased) {
      assert.equal(item.sourceText, pageText.slice(item.sourceStart, item.sourceEnd));
      assert.equal(item.documentId, documentId);
      assert.equal(item.pageNumber, 1);
      assert.equal(item.method, "PDF text");
    }
    const findings = expected.map(([category, text, sourceText]) => ({ category, text, sourceText, documentId, pageNumber: 1 }));
    providerOutput = { items: [
      ...findings,
      { ...findings[0], text: "Diabetes", sourceText: "No history of tuberculosis, cancer,\nDiabetes, or asthma." },
      { ...findings[0], text: "Pneumonia", sourceText: "Possible pneumonia." },
      { ...findings[6], text: "myalgia and dry mouth", sourceText: adverse },
    ] };
    const result = await POST(request({ confirmed: true, synthetic: true, ...expectedDocument }));
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { items: findings.map((item) => ({
      ...item, method: "AI-assisted", humanVerified: false, requiresHumanVerification: true,
    })), needsReview: [] });
    assert.equal(serverDiagnostics().rejectedByValidation, 3);
  });

  await t.test("discharge summary keeps admission context, discharge doses, follow-up and uncertainty on their original pages", async (dischargeTest) => {
    const documentId = "synthetic-discharge-form";
    const sections = [
      { pageNumber: 1, text: [
        "General Internal Medicine Discharge Summary", "Discharge Diagnosis: Pyelonephritis",
        "DIAGNOSIS (Co-Morbidities and Risks)", "Conditions Impacting Hospital LOS:", "Pre-Existing:",
        "• Hypertension, Type 2 diabetes with no known complications", "Developed:", "• Acute kidney injury, Transaminitis",
        "Conditions Not Impacting LOS:", "• Iron deficiency anemia", "• Asthma was ruled out.", "Risks:", "Include relevant details in this box.",
      ].join("\n") },
      { pageNumber: 2, text: [
        "BPH was the likely underlying cause of the urinary symptoms.", "Allergies:", "• Latex – Causes rashes",
        "Discharge Plan", "Medications at Discharge:", "Unchanged Medications:", "• Proferrin 1 tablet PO daily",
        "• Ramipril 10 mg PO daily", "• Metformin 500 mg PO BID", "Adjusted Medications:", "None",
      ].join("\n") },
      { pageNumber: 3, text: [
        "New Medications:", "• Ciprofloxacin 500 mg twice daily\nfor 7 days", "• Tamsulosin 0.4 mg PO QHS",
        "Discontinued Medications:", "None", "Follow-Up Instructions for Patient:",
        "1. Seek urgent medical assessment if fever and\nurinary symptoms recur.",
        "2. Contact your family physician for dizziness after starting\nthe new prostate medication.",
        "Follow-Up Plan Recommended for Receiving Providers:",
        "1. The admission diagnosis was documented previously. Follow up with the family physician in two weeks.\nPlease repeat AST and ALT at that time.",
        "Referrals and Appointments:", "Appointment With     Date / Time    Comments/Instructions", "Outpatient Urology",
        "A new referral was sent to outpatient urology.\nIf there is no appointment contact within one week, please call.",
        "Discharge Summary Sent To:", "Template: list recipients here.",
      ].join("\n") },
    ];
    const items = extractMedicalInformation(documentId, sections.map((page) => ({ ...page, method: "Selectable text" })));
    assert.deepEqual(items.map(({ category, text, pageNumber }) => [category, text, pageNumber]), [
      ["conditions", "Pyelonephritis", 1], ["conditions", "Hypertension", 1], ["conditions", "Type 2 diabetes", 1],
      ["conditions", "Acute kidney injury", 1], ["conditions", "Transaminitis", 1], ["conditions", "Iron deficiency anemia", 1],
      ["conditions", "Likely BPH", 2], ["allergies", "Latex – Causes rashes", 2],
      ["medications", "Proferrin 1 tablet PO daily", 2], ["medications", "Ramipril 10 mg PO daily", 2],
      ["medications", "Metformin 500 mg PO BID", 2], ["medications", "Ciprofloxacin 500 mg twice daily for 7 days", 3],
      ["medications", "Tamsulosin 0.4 mg PO QHS", 3],
      ["follow-up", "Seek urgent medical assessment if fever and urinary symptoms recur.", 3],
      ["follow-up", "Contact your family physician for dizziness after starting the new prostate medication.", 3],
      ["follow-up", "Follow up with the family physician in two weeks. Please repeat AST and ALT at that time.", 3],
      ["follow-up", "A new referral was sent to outpatient urology. If there is no appointment contact within one week, please call.", 3],
    ]);
    assert.deepEqual(items.slice(0, 6).map(({ conditionStatus }) => conditionStatus), [
      "discharge diagnosis", "pre-existing", "pre-existing", "developed during hospitalization", "developed during hospitalization", undefined,
    ]);
    assert.deepEqual(items.filter(({ category }) => category === "medications").map(({ medicationStatus }) => medicationStatus),
      ["unchanged", "unchanged", "unchanged", "new", "new"]);
    for (const item of items) {
      assert.equal(item.sourceText, sections[item.sectionIndex].text.slice(item.sourceStart, item.sourceEnd));
      assert.equal(item.documentId, documentId);
      assert.equal(item.method, "PDF text");
      assert.equal(item.requiresHumanVerification, true);
    }
    const bph = items.find(({ text }) => text === "Likely BPH");
    assert.match(bph.reviewReasons[0], /uncertain/);
    const sample = [items[0], items[2], bph, items[7], items[9], items[11], ...items.filter(({ category }) => category === "follow-up")];
    expectedDocument = { documentId, sections };
    providerOutput = { items: [
      ...sample.map(({ category, text, sourceText, sourceSentence, pageNumber }) => ({ category, text, sourceText: sourceSentence ?? sourceText, pageNumber, documentId })),
      { category: "medications", text: "Ramipril 99 mg PO daily", sourceText: items[9].sourceText, pageNumber: 2, documentId },
      { category: "conditions", text: "Include relevant details", sourceText: "Include relevant details in this box.", pageNumber: 1, documentId },
    ] };
    const result = await POST(request({ confirmed: true, synthetic: true, ...expectedDocument }));
    assert.equal(result.status, 200);
    const body = await result.json();
    assert.deepEqual(body.items.map(({ text }) => text), sample.filter((item) => item !== bph).map(({ text }) => text));
    assert.equal(body.items.find(({ text }) => text.startsWith("Ramipril")).medicationStatus, "unchanged");
    assert.deepEqual(body.needsReview.map(({ proposedValue, pageNumber, sourceText }) => ({ proposedValue, pageNumber, sourceText })),
      [{ proposedValue: "Likely BPH", pageNumber: 2, sourceText: bph.sourceText }]);
    assert.equal(serverDiagnostics().rejectedByValidation, 2);

    await dischargeTest.test("sparse AI results preserve the full rule-based summary and render the first citation visibly", async () => {
      const diagnosis = items[0];
      const candidate = { category: diagnosis.category, text: diagnosis.text, sourceText: diagnosis.sourceSentence,
        pageNumber: diagnosis.pageNumber, documentId };
      providerOutput = { items: [candidate, { ...candidate, sourceText: "" }, { ...candidate, sourceText: " \n\t " }] };
      const analyze = () => POST(request({ confirmed: true, synthetic: true, ...expectedDocument }));
      const aiAnalysis = await readAiAnalysisResponse(await analyze(), documentId);
      assert.equal(aiAnalysis.status, "ready");
      assert.deepEqual(aiAnalysis.items.map(({ sourceText }) => sourceText), [diagnosis.sourceSentence]);
      assert.deepEqual(serverDiagnostics().rejectionReasons, { conditions: { "invalid-fields": 2 } });

      const file = new File([], "Synthetic discharge summary.pdf");
      const aiOnly = { file, id: documentId, aiAnalysis };
      const render = (document) => renderToStaticMarkup(createElement(UnifiedMedicalSummary, {
        documents: [document], selectedId: documentId, onSelect() {},
      }));
      const html = render(aiOnly);
      assert.match(html, /Choose <strong>Analyze Medical Document<\/strong> to see what RENEW finds/);
      assert.doesNotMatch(html, /<details/);
      assert.ok(html.includes(`>${diagnosis.sourceSentence}</blockquote>`));
      assert.ok(html.includes("Human verification required"));

      const combined = getUnifiedDocumentSummary([{ ...aiOnly, items }], documentId);
      assert.equal(combined.result.items.length, 17);
      assert.deepEqual(Object.fromEntries(["conditions", "medications", "allergies", "follow-up"].map((category) =>
        [category, combined.result.items.filter((item) => item.category === category).length])), {
        conditions: 7, medications: 5, allergies: 1, "follow-up": 4,
      });
      const combinedDiagnosis = combined.result.items[0];
      assert.equal(combinedDiagnosis.method, "both");
      assert.deepEqual(combinedDiagnosis.evidence.map(({ method, sourceText, pageNumber }) => [method, sourceText, pageNumber]),
        [["PDF text", diagnosis.sourceText, 1], ["AI-assisted", diagnosis.sourceSentence, 1]]);
      const mergedHtml = render({ ...aiOnly, items });
      assert.ok(mergedHtml.includes(`>${diagnosis.sourceText}</blockquote>`));
      assert.match(mergedHtml, /Additional supporting quotations \(1\)/);
      assert.ok(mergedHtml.includes(`>${diagnosis.sourceSentence}</blockquote>`));
      assert.match(combined.result.items.find(({ text }) => text === bph.text).reviewReasons[0], /uncertain/);

      providerOutput = { items: [] };
      const noAccepted = await readAiAnalysisResponse(await analyze(), documentId);
      const ruleOnly = getUnifiedDocumentSummary([{ id: documentId, items }], documentId);
      const withEmptyAi = getUnifiedDocumentSummary([{ id: documentId, items, aiAnalysis: noAccepted }], documentId);
      assert.equal(ruleOnly.result.items.length, 17);
      assert.deepEqual(withEmptyAi.result, ruleOnly.result);
    });
  });

  await t.test("aggregates capped chunk results, rejects out-of-chunk citations, and preserves conflicts and review", async () => {
    const documentId = "synthetic-multiple-chunks";
    const five = "The patient takes amlodipine 5 mg daily.";
    const ten = "The patient takes amlodipine 10 mg daily.";
    const rash = "The note mentions an itchy rash after adhesive tape.";
    const document = { documentId, sections: [
      { pageNumber: 1, text: `${five}\n${"Synthetic examination context. ".repeat(230)}${ten}` },
      { pageNumber: 2, text: `${five} ${rash}` },
      { pageNumber: 3, text: `${ten} ${rash}` },
    ] };
    const medication = (text, sourceText, pageNumber) => ({ category: "medications", text, sourceText, pageNumber, documentId });
    const review = (pageNumber) => ({ category: "allergies", text: "itchy rash after adhesive tape", sourceText: rash, pageNumber, documentId });
    const first = medication("amlodipine 5 mg daily", five, 1);
    const last = medication("amlodipine 10 mg daily", ten, 1);
    const candidates = [first, last, { ...first, pageNumber: 2 }, { ...last, pageNumber: 3 }, review(2), review(3)];
    expectedChunks = chunkMedicalDocument(document);
    const expectedRequests = expectedChunks.length;
    const startingCalls = fetch.mock.callCount();
    providerOutput = (chunk) => ({ items: chunk.sections[0].text.startsWith(five) && chunk.sections[0].pageNumber === 1
      ? [...Array(15).fill(first), last]
      : candidates.filter((item) => chunk.sections.some(({ pageNumber, text }) => pageNumber === item.pageNumber && text.includes(item.sourceText))) });

    const result = await POST(request({ confirmed: true, synthetic: true, ...document }));
    assert.equal(result.status, 200);
    const { items, needsReview } = await result.json();
    const verification = { method: "AI-assisted", humanVerified: false, requiresHumanVerification: true };
    assert.deepEqual(items, [{ ...first, ...verification }, { ...last, ...verification }]);
    const { text: proposedValue, ...evidence } = review(2);
    assert.deepEqual(needsReview, [{ ...evidence, ...verification, proposedValue, reason: "uncertain-interpretation" }]);
    assert.equal(fetch.mock.callCount() - startingCalls, expectedRequests);
    assert.equal(expectedChunks.length, 0);
    const diagnostics = serverDiagnostics();
    assert.equal(diagnostics.chunksProcessed, expectedRequests);
    assert.equal(diagnostics.chunksAtCandidateLimit, 1);
    assert.equal(diagnostics.chunkCandidateCounts[0], 16);
    assert.equal(diagnostics.chunkCandidateCounts.length, expectedRequests);
    assert.equal(diagnostics.chunkCandidateCounts.reduce((total, count) => total + count, 0), diagnostics.returnedByAi);
    assert.ok(diagnostics.returnedByAi > 16);
    assert.deepEqual(diagnostics.rejectionReasons, { medications: { "quotation-outside-chunk": 1 } });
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
