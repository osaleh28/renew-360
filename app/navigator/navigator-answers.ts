import type { Patient } from "../../src/types/patient";
import { getBarrierSituation } from "../components/healthcare-barrier-storage.ts";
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
const careRoute = { href: "/careroute#careroute-plan-heading", label: "Review your plan and resource links in CareRoute" };
export const healthSummaryLink = { href: "/medbridge", label: "Open My Health Summary" };
type NavigatorLink = { href: string; label: string };

export type NavigatorAnswer = { summary: string; items: string[]; links: NavigatorLink[] };

const detailLimit = 3;

export const appointmentReviewQuestions = {
  supply: "Can we review my reported supply and plan how I can keep getting my medication?",
  medications: "Can you review the differing medication information in my records? The differences need human review.",
  access: "Can you help me plan a next step for the healthcare barriers I recorded?",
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

export function readNavigatorAnswer(question: NavigatorQuestion, patient: Patient, readSnapshot: (key: string) => string | null): NavigatorAnswer {
  const data = readContinuityPassport(patient, readSnapshot);
  const hasRecordDifferences = !!data.discrepancies?.issues.length;
  const hasSupplyConcerns = data.supplyConcerns.length > 0;
  const hasAccessBarriers = data.accessPlan.length > 0;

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
      if (hasAccessBarriers) {
        items.push(appointmentReviewQuestions.access);
        links.push(careRoute);
      }
      return {
        summary: items.length ? "Here are questions you can bring up based on what you saved."
          : "No concerns are currently saved in this browser. If you have a question, bring it to your healthcare professional.",
        items,
        links,
      };
    }
    case "access":
      return {
        summary: hasAccessBarriers ? "Open CareRoute for the full list of saved barriers, suggested next steps, and resource links for supported barriers."
          : "No healthcare access barriers are currently saved in this browser. You can record a barrier on the Dashboard if you have one.",
        items: data.accessPlan.slice(0, detailLimit).map(({ barrier, guidance, status }) => {
          const label = getBarrierSituation(barrier.type, barrier.situation)?.label ?? barrier.type;
          if (!guidance) return `${label}. No suggested step is listed for this saved barrier.`;
          if (status === "worked") return `${label}. You reported that the first step worked.`;
          if (status === "did-not-work") return `${label}. You reported that the first step didn’t work. ${guidance.alternative}`;
          return `${label}. ${guidance.primary}`;
        }),
        links: [careRoute],
      };
    case "appointment": {
      const items: string[] = [];
      if (data.conditions.length || data.medications.length || data.allergies.unknown || data.allergies.entries.length) {
        items.push("Review the patient-reported information in My Health Summary and note anything you want to check.");
      }
      if (hasSupplyConcerns) items.push("Bring your saved supply estimates if you want to discuss how much medication you have available.");
      if (hasRecordDifferences) items.push("If available, bring the source records for any possible medication discrepancies so a healthcare professional can compare them.");
      if (hasAccessBarriers) items.push("Bring any questions about the healthcare access barriers you recorded.");
      return {
        summary: "Review My Health Summary before an appointment. You can print or save a copy to bring with you.",
        items,
        links: hasRecordDifferences ? [healthSummaryLink, handoff] : [healthSummaryLink],
      };
    }
  }
}
