import type { Patient } from "../../src/types/patient";
import { getComparisonGuidance } from "../careroute/comparison-guidance.ts";
import { findingFollowUpsStorageKey, readFindingFollowUps } from "../careroute/finding-follow-up.ts";
import { readPatientHealthInformation } from "../continuity-passport/passport-data.ts";
import { comparisonStorageKey, readSavedComparison } from "../handoff-intelligence/comparison-snapshot.ts";
import { medicationIssuesStorageKey } from "../medsafe/medication-issues.ts";
import { appointmentReviewQuestions } from "../navigator/navigator-answers.ts";

export const handoffTasks = [
  { id: "review-medications", label: "Review my medications and possible discrepancies.", href: "#health-information-heading", link: "Review my health information" },
  { id: "check-supply", label: "Check my remaining medication supply.", href: "/medsafe#medsafe-medications-heading", link: "Open medication supply calculator" },
  { id: "review-access", label: "Review healthcare barriers and available resources.", href: "/careroute#careroute-plan-heading", link: "Review barriers and resources in CareRoute" },
  { id: "prepare-questions", label: "Prepare questions for my first healthcare appointment.", href: "#medbridge-appointment", link: "Prepare appointment questions" },
  { id: "review-passport", label: "Review and print My Health Summary.", href: "#print-health-summary", link: "Go to print options" },
] as const;

export type HandoffTaskId = (typeof handoffTasks)[number]["id"];

export function handoffChecklistKey(patientId: string) {
  return "renew360:medbridge-checklist:" + JSON.stringify(patientId);
}

export function appointmentPreparationKey(patientId: string) {
  return "renew360:medbridge-preparation:" + JSON.stringify(patientId);
}

export function readHandoffProgress(snapshot: string | null): HandoffTaskId[] {
  try {
    const data: unknown = JSON.parse(snapshot ?? "null");
    if (data && typeof data === "object" && "completed" in data && Array.isArray(data.completed)) {
      const completed = data.completed;
      return handoffTasks.filter(({ id }) => completed.includes(id)).map(({ id }) => id);
    }
  } catch {
    // An unreadable snapshot has no saved checklist progress.
  }
  return [];
}

export function updateHandoffProgress(snapshot: string | null, task: HandoffTaskId, checked: boolean) {
  const completed = readHandoffProgress(snapshot);
  return { completed: handoffTasks.filter(({ id }) => id === task ? checked : completed.includes(id)).map(({ id }) => id) };
}

export type AppointmentPreparation = { date: string; provider: string; questions: string };

export const providerMaxLength = 120;
export const questionsMaxLength = 2000;

export function isAppointmentDate(value: string) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function readAppointmentPreparation(snapshot: string | null): AppointmentPreparation {
  try {
    const data: unknown = JSON.parse(snapshot ?? "null");
    if (data && typeof data === "object" && !Array.isArray(data)) {
      const { date, provider, questions } = data as Partial<Record<keyof AppointmentPreparation, unknown>>;
      return {
        date: typeof date === "string" && isAppointmentDate(date) ? date : "",
        provider: typeof provider === "string" ? provider.slice(0, providerMaxLength) : "",
        questions: typeof questions === "string" ? questions.slice(0, questionsMaxLength) : "",
      };
    }
  } catch {
    // An unreadable snapshot has no saved appointment details.
  }
  return { date: "", provider: "", questions: "" };
}

export function readHealthSummary(patient: Patient, readSnapshot: (key: string) => string | null) {
  const { patientId } = patient;
  const healthInformation = readPatientHealthInformation(patient, readSnapshot);
  const comparison = readSavedComparison(patientId,
    readSnapshot(comparisonStorageKey(patientId)), readSnapshot(medicationIssuesStorageKey(patientId)));
  const followUps = comparison ? readFindingFollowUps(readSnapshot(findingFollowUpsStorageKey(comparison)), comparison) : {};
  const questions = new Set<string>();
  if (healthInformation.supplyConcerns.length) questions.add(appointmentReviewQuestions.supply);
  for (const finding of comparison?.findings ?? []) questions.add(getComparisonGuidance(finding).question);
  if (healthInformation.accessPlan.some(({ status }) => status !== "worked")) questions.add(appointmentReviewQuestions.access);
  return { healthInformation, comparison, followUps, suggestedQuestions: [...questions] };
}

export type HealthSummaryData = ReturnType<typeof readHealthSummary>;
