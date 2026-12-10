import { getBarrierSituation, type Barrier } from "../components/healthcare-barrier-storage.ts";

const accessRules = {
  insurance: {
    descriptions: [
      /^(?:(?:i have )?no|i (?:do not|don't) have|without) (?:health )?insurance(?: coverage)?$/,
      /^(?:i am |i'm )?(?:currently )?uninsured$/,
    ],
    primary: "Ask a community health center about services for uninsured patients and possible sliding-fee options.",
    alternative: "Ask a reentry organization or community navigator about other healthcare access programs.",
  },
  identification: {
    descriptions: [
      /^(?:(?:i have )?no |i (?:do not|don't) have (?:an? )?)(?:government[- ]issued )?(?:photo )?(?:id|identification)$/,
    ],
    primary: "Ask the clinic what alternative documents it accepts for registration.",
    alternative: "Ask a case manager or reentry organization for help obtaining identification.",
  },
  transportation: {
    descriptions: [
      /^transportation (?:difficulties|problems)$/,
      /^(?:(?:i have )?no|i (?:do not|don't) have) (?:reliable )?transportation$/,
      /^(?:the )?bus route is unavailable$/,
      /^(?:no|i (?:do not|don't) have a) ride to (?:my )?appointments$/,
    ],
    primary: "Ask whether an appropriate telephone or video appointment is available.",
    alternative: "Ask about transportation assistance through a care coordinator or community program.",
  },
  primaryCare: {
    descriptions: [
      /^(?:(?:i have )?no |i (?:do not|don't) have (?:a )?)(?:primary[- ]care (?:provider|doctor|physician)|pcp)$/,
    ],
    primary: "Ask a community health center about establishing primary care.",
    alternative: "Ask a reentry navigator about other available primary care options.",
  },
  medication: {
    descriptions: [
      /^(?:difficulty (?:with )?|i have (?:difficulty|trouble) )(?:getting|accessing|obtaining|filling) (?:my )?(?:prescribed )?(?:medications?|prescriptions?)$/,
      /^(?:i (?:cannot|can't)|(?:i am )?unable to) (?:get|access|obtain|fill) (?:my )?(?:prescribed )?(?:medications?|prescriptions?)$/,
      /^medication access difficulties$/,
    ],
    primary: "Contact a pharmacy or healthcare professional about medication access and continuity.",
    alternative: "Ask a community health center or care coordinator about available medication assistance.",
  },
};

type AccessGuidance = Pick<(typeof accessRules)[keyof typeof accessRules], "primary" | "alternative">;

const structuredRules: Partial<Record<string, keyof typeof accessRules>> = {
  uninsured: "insurance",
  "no-government-id": "identification",
  "transportation-difficulty": "transportation",
  "no-primary-care-provider": "primaryCare",
  "medication-access-difficulty": "medication",
};

function findRule({ type, description, situation }: Barrier) {
  if (situation !== undefined) {
    const choice = getBarrierSituation(type, situation);
    const rule = choice && structuredRules[choice.id];
    return rule ? accessRules[rule] : undefined;
  }

  const wording = description?.trim().toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[‐‑–—]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/[.!]+$/, "")
    .trimEnd();

  // Whole statements only. A description may qualify or contradict its broad category.
  if (description?.trim()) {
    return Object.values(accessRules).find(({ descriptions }) => descriptions.some((pattern) => pattern.test(wording ?? "")));
  }
  if (type === "Transportation") return accessRules.transportation;
  if (type === "Medication access") return accessRules.medication;
  return undefined;
}

export function buildHealthcareAccessPlan(barriers: readonly Barrier[]): { barrier: Barrier; guidance?: AccessGuidance }[] {
  return barriers.map((barrier) => {
    const rule = findRule(barrier);
    return { barrier, guidance: rule && { primary: rule.primary, alternative: rule.alternative } };
  });
}

export type HealthcareResourceCategory = keyof typeof accessRules;

export function getHealthcareResourceCategory(barrier: Barrier) {
  const matched = findRule(barrier);
  return (Object.keys(accessRules) as HealthcareResourceCategory[]).find((category) => accessRules[category] === matched);
}
