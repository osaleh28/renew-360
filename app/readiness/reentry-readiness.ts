import { currentLevel, isUnsuccessful, type CareNavigation, type NavigationLevel } from "../careroute/care-navigation.ts";
import { comparisonFindingId, type ComparisonSnapshot, type SavedFinding } from "../handoff-intelligence/comparison-snapshot.ts";
import { getFindingPriority } from "../handoff-intelligence/finding-priority.ts";
import { checkReviewId, findingReviewId, getFindingReviewStatus, isResolvedReview, type FindingReviews } from "../handoff-intelligence/finding-review.ts";

// A release-preparation checklist. The percentage is checklist completion, not a clinical safety score.

export const manualReadinessItems = {
  insurance: "Insurance or Medicaid is active",
  pharmacy: "I know which pharmacy will fill my prescriptions",
  "behavioral-health": "Behavioral health or treatment follow-up is arranged",
  transportation: "I have a ride to my first appointments",
  "health-summary": "I printed or saved my Health Passport",
} as const;

export type ManualReadinessItem = keyof typeof manualReadinessItems;
export type ManualReadiness = Partial<Record<ManualReadinessItem, boolean>>;

export type ReadinessItem = {
  id: string;
  label: string;
  done: boolean;
  basis: "From your records" | "From CareRoute" | "You checked this" | "Not yet";
  detail: string;
  manual?: ManualReadinessItem;
  href?: string;
};

export type HighRiskItem = { id: string; title: string; href: string };

export function readinessStorageKey(patientId: string) {
  return "renew360:reentry-readiness:" + JSON.stringify(patientId);
}

export function readManualReadiness(raw: string | null, patientId: string): ManualReadiness {
  if (!raw) return {};
  try {
    const saved = JSON.parse(raw);
    if (saved?.version !== 1 || saved.patientId !== patientId || !saved.items || typeof saved.items !== "object") return {};
    return Object.fromEntries(Object.entries(saved.items).filter((entry): entry is [ManualReadinessItem, boolean] =>
      Object.hasOwn(manualReadinessItems, entry[0]) && typeof entry[1] === "boolean"));
  } catch {
    return {};
  }
}

const compareHref = "/handoff-intelligence#document-comparison";
const careRouteHref = "/careroute#care-route";
const levelOrder: NavigationLevel[] = ["suggested", "contacted", "scheduled", "visited", "verified"];

function reachedLevel(navigation: CareNavigation | undefined, need: "clinic" | "pharmacy", level: NavigationLevel) {
  return (navigation?.attempts ?? []).some((attempt) => attempt.need === need && !isUnsuccessful(attempt) &&
    levelOrder.indexOf(currentLevel(attempt)) >= levelOrder.indexOf(level));
}

function reconciliation(id: string, label: string, noun: string, category: SavedFinding["category"],
  comparison: ComparisonSnapshot | undefined, reviews: FindingReviews): ReadinessItem {
  if (!comparison) return { id, label, done: false, basis: "Not yet", detail: "Compare your records first.", href: compareHref };
  const findings = comparison.findings.filter((finding) => finding.category === category);
  const resolved = findings.filter((finding) => isResolvedReview(getFindingReviewStatus(reviews, findingReviewId(comparison, finding)))).length;
  if (!findings.length) return { id, label, done: true, basis: "From your records", detail: `No ${noun} differences between your records.` };
  return {
    id, label, done: resolved === findings.length, basis: resolved === findings.length ? "From your records" : "Not yet", href: compareHref,
    detail: `${resolved} of ${findings.length} ${noun} ${findings.length === 1 ? "difference" : "differences"} confirmed with your care team.`,
  };
}

function highRiskTitle(finding: SavedFinding) {
  const values = finding.sources.flatMap(({ values }) => values.map(({ text }) => text));
  const name = finding.medicationName ?? values[0] ?? "A record entry";
  const subject = name.charAt(0).toUpperCase() + name.slice(1);
  if (finding.category === "allergies" && finding.type === "direct-conflict") {
    const allergen = values.find((text) => !/no known/i.test(text)) ?? "An allergy";
    return `${allergen.split(/\s*\(/)[0]} allergy conflicts with "No Known Allergies"`;
  }
  if (finding.category === "medications") {
    return finding.type === "present-in-one" ? `${subject} is listed in only one record` : `${subject} dose or schedule differs between records`;
  }
  return `${subject}: ${finding.description.replace(/\.$/, "")}`;
}

/** Discrepancies from the patient's record library, with whether each was resolved with professional confirmation. */
export type LibraryReconciliation = {
  discrepancies: readonly { id: string; category: "medications" | "diagnoses" | "allergies" | "labs" | "follow-up"; priority: string; title: string }[];
  isResolved: (id: string) => boolean;
};

const discrepanciesHref = "/discrepancies";

function libraryReconciliation(id: string, label: string, noun: string, category: LibraryReconciliation["discrepancies"][number]["category"],
  library: LibraryReconciliation): ReadinessItem {
  const list = library.discrepancies.filter((discrepancy) => discrepancy.category === category);
  const resolved = list.filter(({ id: discrepancyId }) => library.isResolved(discrepancyId)).length;
  if (!list.length) return { id, label, done: true, basis: "From your records", detail: `No ${noun} discrepancies in your records.` };
  return {
    id, label, done: resolved === list.length, basis: resolved === list.length ? "From your records" : "Not yet", href: discrepanciesHref,
    detail: `${resolved} of ${list.length} ${noun} ${list.length === 1 ? "discrepancy" : "discrepancies"} resolved with professional confirmation.`,
  };
}

export function getReentryReadiness({ comparison, reviews, navigation, daysLeft, manual, library }: {
  /** When the patient has a record library, it replaces the single saved comparison. */
  library?: LibraryReconciliation;
  comparison?: ComparisonSnapshot;
  reviews: FindingReviews;
  navigation?: CareNavigation;
  /** Days of supply known for each medication, from MedSafe or CareRoute. */
  daysLeft: Record<string, number>;
  manual: ManualReadiness;
}) {
  const supplies = Object.entries(daysLeft);
  const lowSupply = supplies.filter(([, days]) => days <= 7);
  const clinicScheduled = reachedLevel(navigation, "clinic", "scheduled");
  const pharmacyContacted = reachedLevel(navigation, "pharmacy", "contacted");

  const manualItem = (id: ManualReadinessItem, automatic?: { done: boolean; detail: string }): ReadinessItem => automatic?.done
    ? { id, label: manualReadinessItems[id], done: true, basis: "From CareRoute", detail: automatic.detail }
    : { id, label: manualReadinessItems[id], done: Boolean(manual[id]), basis: manual[id] ? "You checked this" : "Not yet", manual: id,
      detail: automatic?.detail ?? "Check this when it is done." };

  const items: ReadinessItem[] = [
    ...(library ? [
      libraryReconciliation("medications", "Medication differences resolved", "medication", "medications", library),
      libraryReconciliation("allergies", "Allergy records agree", "allergy", "allergies", library),
      libraryReconciliation("conditions", "Diagnoses match across records", "diagnosis", "diagnoses", library),
    ] : [
      reconciliation("medications", "Medication differences resolved", "medication", "medications", comparison, reviews),
      reconciliation("allergies", "Allergy records agree", "allergy", "allergies", comparison, reviews),
      reconciliation("conditions", "Diagnoses match across records", "diagnosis", "conditions", comparison, reviews),
    ]),
    {
      id: "supply", label: "Medication supply checked", href: careRouteHref,
      done: supplies.length > 0 && lowSupply.length === 0,
      basis: supplies.length > 0 && lowSupply.length === 0 ? "From CareRoute" : "Not yet",
      detail: !supplies.length ? "Enter how many days of medication you have left in CareRoute."
        : lowSupply.length ? `${lowSupply.length} ${lowSupply.length === 1 ? "medication has" : "medications have"} 7 days or less left.`
          : `Supply entered for ${supplies.length} ${supplies.length === 1 ? "medication" : "medications"}, all more than 7 days.`,
    },
    {
      id: "primary-care", label: "Primary care appointment scheduled", href: careRouteHref,
      done: clinicScheduled, basis: clinicScheduled ? "From CareRoute" : "Not yet",
      detail: clinicScheduled ? "You reported a scheduled appointment in My Care Route." : "Track a clinic in My Care Route and report when it is scheduled.",
    },
    manualItem("insurance"),
    manualItem("pharmacy", { done: pharmacyContacted, detail: pharmacyContacted ? "You reported contacting a pharmacy in My Care Route." : "Check this, or track a pharmacy in My Care Route." }),
    manualItem("behavioral-health"),
    manualItem("transportation"),
    manualItem("health-summary"),
  ];

  const highRisk: HighRiskItem[] = [];
  if (library) {
    for (const discrepancy of library.discrepancies) {
      if (discrepancy.priority === "high" && !library.isResolved(discrepancy.id)) {
        highRisk.push({ id: discrepancy.id, title: discrepancy.title, href: `${discrepanciesHref}#${discrepancy.id}` });
      }
    }
  } else if (comparison) {
    comparison.findings.forEach((finding, index) => {
      const status = getFindingReviewStatus(reviews, findingReviewId(comparison, finding));
      if (getFindingPriority(finding) !== "high" || isResolvedReview(status)) return;
      highRisk.push({
        id: findingReviewId(comparison, finding),
        title: highRiskTitle(finding),
        href: "/handoff-intelligence#" + comparisonFindingId(comparison.comparisonId, index),
      });
    });
    for (const check of comparison.checks ?? []) {
      const id = checkReviewId(check);
      if (check.priority === "high" && !isResolvedReview(getFindingReviewStatus(reviews, id))) {
        highRisk.push({ id, title: check.title, href: compareHref });
      }
    }
  }
  for (const [name, days] of lowSupply) {
    highRisk.push({ id: "supply:" + name, title: `${name.charAt(0).toUpperCase() + name.slice(1)}: ${days <= 0 ? "may have run out" : `${days} ${days === 1 ? "day" : "days"} left`}`, href: careRouteHref });
  }

  const completed = items.filter(({ done }) => done).length;
  return { items, completed, total: items.length, highRisk };
}
