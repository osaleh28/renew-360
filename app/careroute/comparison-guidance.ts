import type { SavedFinding } from "../handoff-intelligence/comparison-snapshot.ts";

const guidance = {
  medications: {
    title: "Medication instructions differ",
    question: "Ask a pharmacist or healthcare professional to confirm your current medication instructions.",
  },
  conditions: {
    title: "Diagnoses or conditions differ",
    question: "Ask your healthcare professional to review the differences in your medical history.",
  },
  allergies: {
    title: "Allergy information differs",
    question: "Ask a healthcare professional to verify and update your allergy information.",
  },
  "follow-up": {
    title: "Follow-up instructions differ",
    question: "Ask which follow-up instructions are current.",
  },
};

export function getComparisonGuidance({ category, type }: SavedFinding) {
  return category === "medications" && type === "present-in-one"
    ? {
      title: "Medication listed in one record",
      question: "Ask whether the medication was intentionally changed or simply not documented.",
    }
    : guidance[category];
}
