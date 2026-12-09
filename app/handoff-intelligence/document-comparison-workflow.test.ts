import assert from "node:assert/strict";
import test from "node:test";
import { analyzeMedicalDocument, type LocalAnalysis } from "./document-analysis.ts";
import type { DocumentComparisonResult, DocumentComparisonSource } from "./document-comparison-data";
import { createDocumentComparisonWorkflow, type AnalyzeForComparison, type ComparisonProgress } from "./document-comparison-workflow.ts";
import type { DocumentTextSection } from "./document-reading";

const first = { id: "first", name: "Fictional first record.pdf" };
const second = { id: "second", name: "Fictional second record.pdf" };
const third = { id: "third", name: "Fictional third record.pdf" };
const documents = [first, second, third];
const passages: Record<string, DocumentTextSection> = {
  first: { method: "Selectable text", pageNumber: 2, text: "Medications: ramipril 5 mg daily" },
  second: { method: "Selectable text", pageNumber: 7, text: "Medications: ramipril 10 mg daily" },
  third: { method: "Selectable text", pageNumber: 4, text: "Medications: ramipril 20 mg daily" },
};

async function extract(id: string, sections: readonly DocumentTextSection[] = [passages[id]]) {
  const analysis = await analyzeMedicalDocument(id, async () => sections, () => {});
  assert.ok(analysis);
  return analysis;
}

function setup() {
  const workflow = createDocumentComparisonWorkflow();
  const completed: DocumentComparisonResult[] = [];
  const errors: string[] = [];
  const progress: ComparisonProgress[] = [];
  const analyzedIds: string[] = [];
  const results = new Map<string, LocalAnalysis>();
  const analyzers = new Map<string, AnalyzeForComparison>(documents.map(({ id }) => [id, async (report) => {
    analyzedIds.push(id);
    report("extracting");
    const result = await extract(id);
    results.set(id, result);
    return result;
  }]));

  const run = (left: DocumentComparisonSource = first, right: DocumentComparisonSource = second) => workflow.run({
    first: { ...left, ...results.get(left.id) },
    second: { ...right, ...results.get(right.id) },
    getAnalyzer: (id) => analyzers.get(id),
    onProgress: (stage) => progress.push(stage),
    onComplete: (result) => completed.push(result),
    onError: (error) => errors.push(error),
  });
  return { run, cancel: workflow.cancel, completed, errors, progress, analyzedIds, results, analyzers };
}

test("one click prepares both uploaded documents locally and compares their exact evidence", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected network request"); });
  const workflow = setup();
  await workflow.run();
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(workflow.analyzedIds, [first.id, second.id]);
  assert.deepEqual(workflow.progress.map(({ phase }) => phase), ["reading", "extracting", "reading", "extracting", "comparing"]);
  assert.deepEqual(workflow.errors, []);
  assert.equal(workflow.completed.length, 1);
  const [finding] = workflow.completed[0].findings;
  assert.equal(finding.type, "different-value");
  assert.deepEqual([finding.document1, finding.document2].map(({ items }) =>
    items.map(({ documentId, pageNumber, sourceText, requiresHumanVerification }) =>
      [documentId, pageNumber, sourceText, requiresHumanVerification])), [
    [[first.id, 2, "Medications: ramipril 5 mg daily", true]],
    [[second.id, 7, "Medications: ramipril 10 mg daily", true]],
  ]);
});

test("prepares only the missing document and reuses both results for a later comparison", async () => {
  const workflow = setup();
  workflow.results.set(first.id, await extract(first.id));
  await workflow.run();
  assert.deepEqual(workflow.analyzedIds, [second.id]);
  assert.equal(workflow.completed.length, 1);
  workflow.progress.length = 0;
  await workflow.run();
  assert.deepEqual(workflow.analyzedIds, [second.id]);
  assert.deepEqual(workflow.progress, [{ phase: "comparing" }]);
  assert.deepEqual(workflow.completed[1], workflow.completed[0]);
});

test("replaces analysis with a mismatched document reference and accepts empty results for readable documents", async () => {
  const workflow = setup();
  await workflow.run({ ...first, ...await extract(second.id) }, { ...second, ...await extract(second.id, [
    { method: "Selectable text", pageNumber: 1, text: "Fictional narrative without eligible entries." },
  ]) });
  assert.deepEqual(workflow.analyzedIds, [first.id]);
  assert.deepEqual(workflow.errors, []);
  assert.deepEqual(workflow.completed[0].findings, []);
});

for (const phase of ["reading", "extracting"] as const) {
  test(`a failure during ${phase} leaves the successful analysis available to retry`, async () => {
    const workflow = setup();
    const original = workflow.analyzers.get(second.id);
    assert.ok(original);
    workflow.analyzers.set(second.id, async (report) => {
      report(phase);
      throw new Error("Internal failure");
    });

    await workflow.run();
    assert.equal(workflow.completed.length, 0);
    assert.ok(workflow.results.has(first.id));
    assert.equal(workflow.errors.length, 1);
    assert.ok(workflow.errors[0].includes(second.name));
    assert.match(workflow.errors[0], phase === "reading" ? /Could not read usable text/ : /Could not extract medical information/);
    assert.doesNotMatch(workflow.errors[0], /Internal failure/);

    workflow.analyzers.set(second.id, original);
    await workflow.run();
    assert.deepEqual(workflow.analyzedIds, [first.id, second.id]);
    assert.equal(workflow.completed.length, 1);
  });
}

test("repeated clicks while processing share a single comparison request", async () => {
  const workflow = setup();
  const wait = Promise.withResolvers<LocalAnalysis>();
  let reads = 0;
  workflow.analyzers.set(first.id, async () => {
    reads++;
    return wait.promise;
  });
  const request = workflow.run();
  await workflow.run();
  assert.equal(reads, 1);
  assert.deepEqual(workflow.completed, []);
  wait.resolve(await extract(first.id));
  await request;
  assert.equal(workflow.completed.length, 1);
  assert.deepEqual(workflow.analyzedIds, [second.id]);
});

test("switching documents discards the old comparison while keeping completed local analysis", async () => {
  const workflow = setup();
  const wait = Promise.withResolvers<LocalAnalysis>();
  workflow.analyzers.set(first.id, async () => {
    const result = await wait.promise;
    workflow.results.set(first.id, result);
    return result;
  });
  const previous = workflow.run();
  workflow.cancel();
  await workflow.run(second, third);
  wait.resolve(await extract(first.id));
  await previous;

  assert.equal(workflow.completed.length, 1);
  const [finding] = workflow.completed[0].findings;
  assert.equal(finding.document1.documentId, second.id);
  assert.equal(finding.document2.documentId, third.id);
  assert.deepEqual(workflow.analyzedIds, [second.id, third.id]);
  assert.ok(workflow.results.has(first.id));
  assert.deepEqual(workflow.errors, []);
});
