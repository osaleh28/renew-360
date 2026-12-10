import type { Patient } from "../../src/types/patient";
import { healthcareBarrierStorageKey, readBarriers } from "../components/healthcare-barrier-storage.ts";
import { readContinuityPassport } from "../continuity-passport/passport-data.ts";
import { appointmentPreparationKey, readAppointmentPreparation } from "../medbridge/medbridge-data.ts";
import { medicationIssuesStorageKey, readMedicationIssues } from "../medsafe/medication-issues.ts";
import { healthSummaryLink, navigatorQuestions, readNavigatorAnswer, recordDifferenceItems, type NavigatorAnswer, type NavigatorQuestion } from "./navigator-answers.ts";

const newQuestions = {
  "record-differences": "Which medication records differ?",
  preparation: "What have I saved for my appointment?",
  resources: "Where can I look for local resources?",
  "saved-information": "What healthcare information do I have saved?",
} as const;

export type NavigatorFollowUp = NavigatorQuestion | keyof typeof newQuestions;

export const navigatorTopics = {
  medications: {
    title: "My medications",
    response: "Review your saved supply estimates and any differences between medication records.",
    followUps: ["medications", "record-differences"],
  },
  appointment: {
    title: "My healthcare appointment",
    response: "My Health Summary can help you get ready. Review your saved notes, questions to ask, or what to bring.",
    followUps: ["preparation", "ask", "appointment"],
  },
  access: {
    title: "Finding healthcare resources",
    response: "CareRoute shows suggested steps for supported barriers and links you can open yourself.",
    followUps: ["access", "resources"],
  },
  information: {
    title: "Understanding my available medical information",
    response: "My Health Summary brings together saved information for an appointment. Differences between medical records need professional review.",
    followUps: ["saved-information", "record-differences"],
  },
} as const satisfies Record<string, { title: string; response: string; followUps: readonly NavigatorFollowUp[] }>;

export type NavigatorTopic = keyof typeof navigatorTopics;
export type NavigatorStep =
  | { screen: "topics" }
  | { screen: "follow-ups"; topic: NavigatorTopic }
  | { screen: "answer"; topic: NavigatorTopic; question: NavigatorFollowUp };

export type NavigatorChoice =
  | { kind: "topic"; topic: NavigatorTopic }
  | { kind: "follow-up"; question: NavigatorFollowUp }
  | { kind: "back" | "start-over" };

export const initialNavigatorStep: NavigatorStep = { screen: "topics" };

export function followUpLabel(question: NavigatorFollowUp): string {
  if (question in newQuestions) return newQuestions[question as keyof typeof newQuestions];
  return navigatorQuestions.find(({ id }) => id === question)?.text ?? "";
}

export function nextNavigatorStep(step: NavigatorStep, choice: NavigatorChoice): NavigatorStep {
  switch (choice.kind) {
    case "start-over": return initialNavigatorStep;
    case "back": return step.screen === "answer" ? { screen: "follow-ups", topic: step.topic } : initialNavigatorStep;
    case "topic": return step.screen === "topics" ? { screen: "follow-ups", topic: choice.topic } : step;
    case "follow-up": {
      if (step.screen !== "follow-ups" || !navigatorTopics[step.topic].followUps.some((question) => question === choice.question)) return step;
      return { screen: "answer", topic: step.topic, question: choice.question };
    }
  }
}

const appointmentPrep = { href: "/medbridge#medbridge-appointment", label: "Open appointment preparation" };
const records = { href: "/handoff-intelligence#document-comparison", label: "Review sources in Compare My Records" };
const medSafe = { href: "/medsafe#medsafe-issues-heading", label: "See saved medication differences in MedSafe" };
const careRoute = { href: "/careroute#careroute-plan-heading", label: "Find resources in CareRoute" };
const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

export function readNavigatorFollowUp(question: NavigatorFollowUp, patient: Patient, readSnapshot: (key: string) => string | null): NavigatorAnswer {
  const original = navigatorQuestions.find(({ id }) => id === question);
  if (original) return readNavigatorAnswer(original.id, patient, readSnapshot);

  switch (question) {
    case "preparation": {
      const notes = readAppointmentPreparation(readSnapshot(appointmentPreparationKey(patient.patientId)));
      const items: string[] = [];
      if (notes.date) items.push(`Date you entered: ${dateFormat.format(new Date(notes.date + "T00:00:00Z"))}.`);
      if (notes.provider.trim()) items.push(`Clinic or provider you entered: ${notes.provider.trim()}.`);
      if (notes.questions.trim()) items.push("You have saved questions to review in My Health Summary.");
      return {
        summary: items.length ? "These are your preparation notes. Confirm any appointment details directly with the clinic or provider."
          : "No appointment preparation notes are saved. In My Health Summary, you can use the checklist and add a date, clinic, or questions if you know them.",
        items,
        links: [appointmentPrep],
      };
    }
    case "record-differences": {
      const items = recordDifferenceItems(readMedicationIssues(readSnapshot(medicationIssuesStorageKey(patient.patientId)), patient.patientId));
      return {
        summary: items.length ? "Ask a pharmacist or healthcare professional to review the source records together."
          : "No possible medication differences are currently saved in this browser.",
        items,
        links: [medSafe, records],
      };
    }
    case "resources": {
      const barriers = readBarriers(readSnapshot(healthcareBarrierStorageKey(patient.patientId)), patient.healthcareBarriers ?? []);
      return {
        summary: barriers.length ? "In CareRoute, open Find Resources under a supported saved barrier. Confirm services and eligibility directly with the resource."
          : "No healthcare access barriers are saved. You can add one on the Dashboard and check CareRoute for suggested steps and resource links.",
        items: [],
        links: barriers.length ? [careRoute] : [{ href: "/#healthcare-barriers", label: "Edit healthcare barriers on the Dashboard" }, careRoute],
      };
    }
    default: {
      const data = readContinuityPassport(patient, readSnapshot);
      const items: string[] = [];
      if (data.conditions.length) items.push("You have reported medical conditions in My Health Summary.");
      if (data.medications.length) items.push("You have reported medications in My Health Summary.");
      if (data.allergies.entries.length) items.push("You have reported allergies in My Health Summary.");
      if (data.allergies.unknown) items.push("Your saved allergy history is marked unknown.");
      const hasDifferences = !!data.discrepancies?.issues.length;
      if (hasDifferences) items.push("Your saved document comparison has possible medication differences that require human review.");
      return {
        summary: items.length ? "Open My Health Summary to review the information you have saved and see which details need checking."
          : "No reported conditions, medications, allergies, or possible medication differences are currently saved in this browser.",
        items,
        links: hasDifferences ? [healthSummaryLink, records] : [healthSummaryLink],
      };
    }
  }
}
