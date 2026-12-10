import type { Patient } from "../../src/types/patient";
import {
  currentLevel, getActiveAttempt, getConcernStatus, getUnsuccessfulEvent, navigationLevels, navigationStorageKey, readNavigation,
  unsuccessfulReasons,
} from "../careroute/care-navigation.ts";
import { readContinuityPassport, type ContinuityPassportData } from "../continuity-passport/passport-data.ts";

export const navigatorQuestions = [
  { id: "medications", text: "What medications need my attention?" },
  { id: "ask", text: "What should I ask my healthcare professional?" },
  { id: "access", text: "How can I access healthcare?" },
  { id: "appointment", text: "What information should I bring to an appointment?" },
] as const;

export type NavigatorQuestion = (typeof navigatorQuestions)[number]["id"];

const medSafe = { href: "/medsafe", label: "Review in MedSafe" };
const handoff = { href: "/handoff-intelligence#document-comparison", label: "Review sources in Compare My Records" };
const careRoute = { href: "/careroute#care-route", label: "Open My Care Route in CareRoute" };
export const healthSummaryLink = { href: "/medbridge", label: "Open Health Passport" };
type NavigatorLink = { href: string; label: string };

export type NavigatorAnswer = { summary: string; items: string[]; links: NavigatorLink[] };

const detailLimit = 3;

export const appointmentReviewQuestions = {
  supply: "Can we review my reported supply and plan how I can keep getting my medication?",
  medications: "Can you review the differing medication information in my records? The differences need human review.",
};

export function recordDifferenceItems(discrepancies: ContinuityPassportData["discrepancies"]) {
  if (!discrepancies) return [];

  return discrepancies.issues.slice(0, detailLimit).map((issue) => {
    const sources = issue.sources.map(({ citations }, index) => {
      const pages = [...new Set(citations.flatMap(({ pageNumber }) => pageNumber === undefined ? [] : [pageNumber]))].sort((a, b) => a - b);
      const pageLabel = pages.length ? `${pages.length === 1 ? "page" : "pages"} ${pages.join(", ")}` : "page number unavailable";
      return `${discrepancies.documents[index].name} (${pageLabel})`;
    });
    return `${issue.medicationName ?? "Medication name unavailable"}: possible medication difference between ${sources.join(" and ")}. Human review is required.`;
  });
}

function medicationItems({ supplyConcerns, discrepancies }: ContinuityPassportData) {
  const supply = supplyConcerns.slice(0, detailLimit).map(({ medicationName, estimatedFullDays }) =>
    `${medicationName ?? "Medication name unavailable"}: ${estimatedFullDays} full ${estimatedFullDays === 1 ? "day" : "days"} of estimated supply from patient-reported inputs. This estimate is unverified.`);
  return [...supply, ...recordDifferenceItems(discrepancies)];
}

const needLabels = { clinic: "clinic or health center", pharmacy: "pharmacy" } as const;

/** Summarizes My Care Route without provider names, which are not saved for Google listings. */
export function careRouteItems(patientId: string, readSnapshot: (key: string) => string | null) {
  const navigation = readNavigation(readSnapshot(navigationStorageKey(patientId)), patientId);
  const items: string[] = [];
  const active = getActiveAttempt(navigation);
  if (active) {
    const level = navigationLevels.find(({ level }) => level === currentLevel(active))!;
    items.push(`Current attempt (${needLabels[active.need]}): ${level.label.toLowerCase()} · ${level.basis.toLowerCase()}.`);
  }
  const unsuccessful = navigation.attempts.filter((attempt) => getUnsuccessfulEvent(attempt));
  if (unsuccessful.length) {
    const last = getUnsuccessfulEvent(unsuccessful.at(-1)!)!;
    items.push(`${unsuccessful.length} earlier ${unsuccessful.length === 1 ? "attempt" : "attempts"} didn’t work and ${unsuccessful.length === 1 ? "is" : "are"} saved in your route history. Most recent reason: ${unsuccessfulReasons[last.reason].toLowerCase()}.`);
  }
  const discussed = Object.keys(navigation.concerns).filter((id) => getConcernStatus(navigation, id) === "discussed").length;
  if (discussed) items.push(`${discussed} medication ${discussed === 1 ? "concern is" : "concerns are"} reported as discussed at a visit.`);
  return { started: navigation.attempts.length > 0, items };
}

export function readNavigatorAnswer(question: NavigatorQuestion, patient: Patient, readSnapshot: (key: string) => string | null): NavigatorAnswer {
  const data = readContinuityPassport(patient, readSnapshot);
  const hasRecordDifferences = !!data.discrepancies?.issues.length;
  const hasSupplyConcerns = data.supplyConcerns.length > 0;

  switch (question) {
    case "medications": {
      const items = medicationItems(data);
      return {
        summary: items.length ? "Review these saved concerns with a pharmacist or healthcare professional. See MedSafe for the full list."
          : "No medication supply concerns or possible record differences are currently saved in this browser.",
        items,
        links: hasRecordDifferences ? [medSafe, handoff] : [medSafe],
      };
    }
    case "ask": {
      const items: string[] = [];
      const links: NavigatorLink[] = [healthSummaryLink];
      if (hasSupplyConcerns) {
        items.push(appointmentReviewQuestions.supply);
        links.push(medSafe);
      }
      if (hasRecordDifferences) {
        items.push(appointmentReviewQuestions.medications);
        links.push(handoff);
      }
      return {
        summary: items.length ? "Here are questions you can bring up based on what you saved."
          : "No concerns are currently saved in this browser. If you have a question, bring it to your healthcare professional.",
        items,
        links,
      };
    }
    case "access": {
      const route = careRouteItems(patient.patientId, readSnapshot);
      return {
        summary: route.started ? "My Care Route tracks each step toward care. Steps you report are labeled as reported by you."
          : "You haven’t started a care route yet. In CareRoute, choose a clinic, pharmacy, or official directory and track each step toward care.",
        items: route.items,
        links: [careRoute],
      };
    }
    case "appointment": {
      const items: string[] = [];
      if (data.conditions.length || data.medications.length || data.allergies.unknown || data.allergies.entries.length) {
        items.push("Review the patient-reported information in My Health Summary and note anything you want to check.");
      }
      if (hasSupplyConcerns) items.push("Bring your saved supply estimates if you want to discuss how much medication you have available.");
      if (hasRecordDifferences) items.push("If available, bring the source records for any possible medication discrepancies so a healthcare professional can compare them.");
      return {
        summary: "Review My Health Summary before an appointment. You can print or save a copy to bring with you.",
        items,
        links: hasRecordDifferences ? [healthSummaryLink, handoff] : [healthSummaryLink],
      };
    }
  }
}
