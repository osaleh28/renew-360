import type { RecordAnalysis } from "../../src/lib/record-analysis.ts";
import { getDiscrepancyStatus, isResolvedDiscrepancy, type DiscrepancyReviews } from "../records/record-library.ts";

export type VisitQuestion = { id: string; text: string; topic: string; priority: "high" | "medium" | "routine"; source: "record" | "you" };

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

/** Questions for a healthcare professional, built from unresolved discrepancies. */
export function buildVisitQuestions(analysis: RecordAnalysis | undefined, reviews: DiscrepancyReviews, preparation: VisitPreparation): VisitQuestion[] {
  const questions: VisitQuestion[] = [];
  for (const discrepancy of analysis?.discrepancies ?? []) {
    if (isResolvedDiscrepancy(getDiscrepancyStatus(reviews, discrepancy.id))) continue;
    discrepancy.questions.forEach((question, index) => {
      if (discrepancy.priority === "routine" && index > 0) return;
      // Two discrepancies can ask the same thing (the records disagree, and so does your list): ask it once.
      if (questions.some(({ text: asked }) => asked.toLowerCase() === question.toLowerCase())) return;
      questions.push({ id: `${discrepancy.id}:${index}`, text: question, topic: discrepancy.title, priority: discrepancy.priority, source: "record" });
    });
  }
  const rank = { high: 0, medium: 1, routine: 2 };
  questions.sort((a, b) => rank[a.priority] - rank[b.priority]);
  return [...questions, ...preparation.custom.map(({ id, text: question }) => ({ id, text: question, topic: "My own question", priority: "medium" as const, source: "you" as const }))];
}

/** What the Health Passport shows for the next appointment: its details and the questions the patient chose, with any answers. */
export type NextVisit = {
  appointment: VisitPreparation["appointment"];
  questions: { id: string; text: string; topic: string; source: VisitQuestion["source"]; answer?: string }[];
};

export function buildNextVisit(questions: readonly VisitQuestion[], preparation: VisitPreparation): NextVisit {
  return {
    appointment: preparation.appointment,
    questions: questions.filter(({ id }) => !preparation.skipped.includes(id)).map(({ id, text, topic, source }) => {
      const answer = preparation.answers[id]?.trim();
      return { id, text, topic, source, ...(answer && { answer }) };
    }),
  };
}

export function hasNextVisit({ appointment, questions }: NextVisit) {
  return Boolean(questions.length || appointment.date || appointment.provider?.trim() || appointment.reason?.trim());
}
