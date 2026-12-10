import assert from "node:assert/strict";
import test from "node:test";
import type { ComparisonSnapshot, SavedFinding } from "../handoff-intelligence/comparison-snapshot.ts";
import { checkReviewId, findingReviewId } from "../handoff-intelligence/finding-review.ts";
import { getReentryReadiness, readManualReadiness } from "./reentry-readiness.ts";

const patientId = "DEMO-001";
const source = (documentId: string, text: string) => ({
  values: [{ text, pageNumber: 1 }], citations: [{ documentId, sourceText: "- " + text, pageNumber: 1, method: "PDF text" as const }], incomplete: false,
});
const empty = { values: [], citations: [], incomplete: false };
const findings: SavedFinding[] = [
  { category: "medications", type: "present-in-one", description: "This medication was identified in only one document.",
    medicationName: "buprenorphine-naloxone", sources: [source("a", "Buprenorphine-naloxone 8 mg/2 mg once daily"), empty] },
  { category: "allergies", type: "direct-conflict", description: "One record explicitly states No Known Allergies. The other documents this allergen.",
    sources: [source("a", "Penicillin (hives)"), source("b", "No Known Allergies")] },
];
const comparison: ComparisonSnapshot = {
  version: 1, patientId, comparisonId: "c1", completedAt: 1, findings,
  documents: [{ id: "a", name: "Release summary" }, { id: "b", name: "Clinic intake" }],
  checks: [{ kind: "care-gap", ruleId: "GAP-OUD-HANDOFF", priority: "high", title: "No addiction treatment follow-up documented",
    detail: "detail", evidence: [{ documentId: "a", sourceText: "- Opioid use disorder", pageNumber: 1 }] }],
};
test("readiness combines records and patient checks, and keeps high-risk items visible", () => {
  const before = getReentryReadiness({ comparison, reviews: {}, manual: {} });
  assert.equal(before.total, 10);
  assert.equal(before.completed, 1); // No condition differences.
  assert.deepEqual(before.highRisk.map(({ title }) => title), [
    "Buprenorphine-naloxone is listed in only one record",
    'Penicillin allergy conflicts with "No Known Allergies"',
    "No addiction treatment follow-up documented",
  ]);

  const reviews = Object.fromEntries([
    [findingReviewId(comparison, findings[0]), "still-applies" as const],
    [findingReviewId(comparison, findings[1]), "confirmed-first" as const],
    [checkReviewId(comparison.checks![0]), "discussed" as const],
  ]);
  const after = getReentryReadiness({
    comparison, reviews, manual: { appointment: true, insurance: true, transportation: true },
  });
  const done = Object.fromEntries(after.items.map(({ id, done }) => [id, done]));
  assert.deepEqual(done, {
    medications: true, allergies: true, conditions: true, appointment: true, supply: false,
    insurance: true, pharmacy: false, "behavioral-health": false, transportation: true, "health-summary": false,
  });
  assert.deepEqual(after.highRisk, []);
});

test("manual readiness reads only known items for the same patient", () => {
  const raw = JSON.stringify({ version: 1, patientId, items: { insurance: true, unknown: true, pharmacy: "yes" } });
  assert.deepEqual(readManualReadiness(raw, patientId), { insurance: true });
  assert.deepEqual(readManualReadiness(raw, "OTHER"), {});
  assert.deepEqual(readManualReadiness("not json", patientId), {});
});
