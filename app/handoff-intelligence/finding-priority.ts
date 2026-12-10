import { medicationClasses, type MedicationClass } from "../../src/lib/clinical-concepts.ts";
import { readMedication } from "../../src/lib/compare-medical-documents.ts";
import type { ExtractedMedicalItem } from "../../src/lib/extract-medical-information";
import type { SavedFinding } from "./comparison-snapshot.ts";

export type ReviewPriority = "high" | "medium" | "routine";

export const priorityLabels: Record<ReviewPriority, string> = { high: "High priority", medium: "Review", routine: "Routine" };
export const priorityRank: Record<ReviewPriority, number> = { high: 0, medium: 1, routine: 2 };

// Medication groups where a missed or wrong dose can quickly cause harm.
const highRiskClasses = new Set<MedicationClass>(["insulin", "anticoagulant", "moud", "opioid", "antiretroviral", "antipsychotic", "benzodiazepine"]);

function isHighRiskMedication(finding: SavedFinding) {
  const names = [finding.medicationName, ...finding.sources.flatMap(({ values }) => values.map(({ text }) => text))];
  return names.some((name) => name && medicationClasses(readMedication({ text: name } as ExtractedMedicalItem)?.name ?? name)
    .some((medicationClass) => highRiskClasses.has(medicationClass)));
}

export function getFindingPriority(finding: SavedFinding): ReviewPriority {
  switch (finding.category) {
    case "allergies":
      return finding.type === "direct-conflict" ? "high" : "medium";
    case "medications":
      return finding.type === "present-in-one" || isHighRiskMedication(finding) ? "high" : "medium";
    case "conditions":
    case "follow-up":
      return "medium";
  }
}

const unitScale: Record<string, number> = { mcg: 0.001, mg: 1, g: 1000 };

function parseStrength(strength?: string) {
  const match = strength && /^(\d+(?:\.\d+)?) (mcg|mg|g|unit|ml|iu)$/.exec(strength);
  if (!match) return undefined;
  const [, amount, unit] = match;
  const scale = unitScale[unit];
  return scale ? { value: Number(amount) * scale, unit: "mg" } : { value: Number(amount), unit };
}

/** A plain-language size of a documented dose difference, such as "The second record lists a 50% lower dose." */
export function describeDoseDifference(finding: SavedFinding): string | undefined {
  if (finding.category !== "medications" || finding.type !== "different-value") return undefined;
  const [first, second] = finding.sources.map(({ values }) => {
    const strengths = new Set(values.map(({ text }) => readMedication({ text } as ExtractedMedicalItem)?.strength).filter(Boolean));
    return strengths.size === 1 ? parseStrength([...strengths][0]) : undefined;
  });
  if (!first || !second || first.unit !== second.unit || !first.value || first.value === second.value) return undefined;
  const change = Math.round(Math.abs(second.value - first.value) / first.value * 100);
  if (second.value > first.value && second.value / first.value >= 2) {
    return `The second record lists ${Number((second.value / first.value).toFixed(1))} times the dose in the first record.`;
  }
  return `The second record lists a ${change}% ${second.value < first.value ? "lower" : "higher"} dose than the first record.`;
}
