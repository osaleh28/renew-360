import type { RecordAnalysis } from "../../src/lib/record-analysis.ts";
import { getDiscrepancyStatus, isResolvedDiscrepancy, type DiscrepancyReviews } from "../records/record-library.ts";

export type VisitQuestion = { id: string; text: string; topic: string; priority: "high" | "medium" | "routine"; source: "record" | "care-gap" | "you" };

export type VisitPreparation = {
  version: 1;
  patientId: string;
  appointment: { date?: string; provider?: string; reason?: string };
  /** Question ids the patient chose not to bring. */
  skipped: string[];
  custom: { id: string; text: string }[];
  answers: Record<string, string>;
};

export const maxVisitText = 500;

export function visitPrepStorageKey(patientId: string) {
  return "renew360:visit-prep:" + JSON.stringify(patientId);
}

export function emptyVisitPreparation(patientId: string): VisitPreparation {
  return { version: 1, patientId, appointment: {}, skipped: [], custom: [], answers: {} };
}

function text(value: unknown) {
  // Keep spaces as typed; the field is saved on every keystroke.
  return typeof value === "string" && value.trim() ? value.slice(0, maxVisitText) : undefined;
}

export function readVisitPreparation(raw: string | null, patientId: string): VisitPreparation {
  if (!raw) return emptyVisitPreparation(patientId);
  try {
    const value = JSON.parse(raw);
    if (value?.version !== 1 || value.patientId !== patientId) return emptyVisitPreparation(patientId);
    const appointment = value.appointment && typeof value.appointment === "object" ? value.appointment : {};
    return {
      version: 1, patientId,
      appointment: { date: /^\d{4}-\d{2}-\d{2}$/.test(appointment.date ?? "") ? appointment.date : undefined, provider: text(appointment.provider), reason: text(appointment.reason) },
      skipped: Array.isArray(value.skipped) ? value.skipped.filter((id: unknown) => typeof id === "string") : [],
      custom: Array.isArray(value.custom) ? value.custom.flatMap((entry: { id?: unknown; text?: unknown }) =>
        typeof entry?.id === "string" && text(entry.text) ? [{ id: entry.id, text: text(entry.text)! }] : []) : [],
      answers: Object.fromEntries(Object.entries(value.answers && typeof value.answers === "object" ? value.answers : {})
        .flatMap(([id, answer]) => typeof answer === "string" && answer.trim() ? [[id, answer.slice(0, maxVisitText)]] : [])),
    };
  } catch {
    return emptyVisitPreparation(patientId);
  }
}

/** Questions for a healthcare professional, built from unresolved discrepancies and care gaps. */
export function buildVisitQuestions(analysis: RecordAnalysis | undefined, reviews: DiscrepancyReviews, preparation: VisitPreparation): VisitQuestion[] {
  const questions: VisitQuestion[] = [];
  for (const discrepancy of analysis?.discrepancies ?? []) {
    if (isResolvedDiscrepancy(getDiscrepancyStatus(reviews, discrepancy.id))) continue;
    discrepancy.questions.forEach((question, index) => {
      if (discrepancy.priority === "routine" && index > 0) return;
      questions.push({ id: `${discrepancy.id}:${index}`, text: question, topic: discrepancy.title, priority: discrepancy.priority, source: "record" });
    });
  }
  for (const gap of analysis?.careGaps ?? []) {
    questions.push({ id: `gap:${gap.ruleId}`, text: `My records do not show this: ${gap.title.toLowerCase()}. Is something needed?`, topic: gap.title, priority: gap.priority, source: "care-gap" });
  }
  for (const need of analysis?.transitionNeeds ?? []) {
    if (need.priority !== "high") continue;
    questions.push({ id: `need:${need.id}`, text: `${need.title}. Can you help me with this?`, topic: need.title, priority: need.priority, source: "care-gap" });
  }
  const rank = { high: 0, medium: 1, routine: 2 };
  questions.sort((a, b) => rank[a.priority] - rank[b.priority]);
  return [...questions, ...preparation.custom.map(({ id, text: question }) => ({ id, text: question, topic: "My own question", priority: "medium" as const, source: "you" as const }))];
}
