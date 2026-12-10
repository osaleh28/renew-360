// Deterministic safety checks that run after two records are compared.
// - Therapeutic duplication within one record
// - Out-of-range results that appear in only one record
// - Care-gap rules: something a condition or medication usually needs that no uploaded record mentions
// Every check names the rule it applied. Results are prompts for professional review, not treatment advice.

import { conditionKey, medicationClasses, medicationClassLabels, medicationKey, type MedicationClass } from "./clinical-concepts.ts";
import { readMedication } from "./compare-medical-documents.ts";
import type { ExtractedMedicalItem } from "./extract-medical-information";
import { extractLabResults, isOutOfRange, type LabId, type LabResult } from "./lab-results.ts";

export const careRulesVersion = "RENEW care-gap rules 1.0";

export type CheckPriority = "high" | "medium";
export type CheckEvidence = { documentId: string; sourceText: string; pageNumber?: number };

export type SafetyCheck = {
  kind: "duplicate-therapy" | "result-not-carried-forward" | "care-gap";
  ruleId: string;
  priority: CheckPriority;
  title: string;
  detail: string;
  evidence: CheckEvidence[];
};

export type RuleResult = {
  ruleId: string;
  name: string;
  status: "gap" | "found" | "not-applicable";
  summary: string;
};

export type CheckDocument = {
  id: string;
  name: string;
  items: readonly Pick<ExtractedMedicalItem, "category" | "text" | "sourceText" | "pageNumber" | "documentId">[];
  sections?: readonly { text: string; pageNumber?: number }[];
};

function cite(item: { documentId: string; sourceText: string; pageNumber?: number }): CheckEvidence {
  return { documentId: item.documentId, sourceText: item.sourceText.trim(), pageNumber: item.pageNumber };
}

function title(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type ReadMedication = { key: string; name: string; classes: readonly MedicationClass[]; item: CheckDocument["items"][number] };

function medicationsOf(document: CheckDocument): ReadMedication[] {
  return document.items.filter(({ category }) => category === "medications").flatMap((item) => {
    const medication = readMedication(item as ExtractedMedicalItem);
    if (!medication) return [];
    return [{ key: medicationKey(medication.name), name: medication.name, classes: medicationClasses(medication.name), item }];
  });
}

// Classes where two different drugs together are commonly intended (for example, basal and mealtime insulin).
const duplicateExempt = new Set<MedicationClass>(["insulin", "antiretroviral"]);

function duplicateTherapy(document: CheckDocument, medications: ReadMedication[]): SafetyCheck[] {
  const checks: SafetyCheck[] = [];
  const byClass = new Map<MedicationClass, ReadMedication[]>();
  for (const medication of medications) {
    for (const medicationClass of medication.classes) {
      const list = byClass.get(medicationClass) ?? [];
      if (!list.some(({ key }) => key === medication.key)) list.push(medication);
      byClass.set(medicationClass, list);
    }
  }
  for (const [medicationClass, list] of byClass) {
    if (list.length < 2 || duplicateExempt.has(medicationClass)) continue;
    checks.push({
      kind: "duplicate-therapy", ruleId: "DUP-CLASS", priority: medicationClass === "anticoagulant" || medicationClass === "moud" ? "high" : "medium",
      title: `Two ${medicationClassLabels[medicationClass]} medications in one record`,
      detail: `${document.name} lists ${list.map(({ name }) => title(name)).join(" and ")}, which belong to the same medication group. ` +
        "Ask a doctor or pharmacist whether both are meant to be taken.",
      evidence: list.map(({ item }) => cite(item)),
    });
  }
  const ace = byClass.get("ace-inhibitor") ?? [];
  const arb = byClass.get("arb") ?? [];
  if (ace.length && arb.length) {
    checks.push({
      kind: "duplicate-therapy", ruleId: "DUP-ACE-ARB", priority: "high",
      title: "ACE inhibitor and ARB listed together",
      detail: `${document.name} lists ${title(ace[0].name)} (ACE inhibitor) and ${title(arb[0].name)} (ARB). These both act on the same ` +
        "blood pressure system and are usually not taken together. Confirm with a doctor or pharmacist which one is current.",
      evidence: [cite(ace[0].item), cite(arb[0].item)],
    });
  }
  const opioid = byClass.get("opioid") ?? [];
  const benzodiazepine = byClass.get("benzodiazepine") ?? [];
  if (opioid.length && benzodiazepine.length) {
    checks.push({
      kind: "duplicate-therapy", ruleId: "COMBO-OPIOID-BENZO", priority: "high",
      title: "Opioid and benzodiazepine listed together",
      detail: `${document.name} lists ${title(opioid[0].name)} and ${title(benzodiazepine[0].name)}. Taking these together raises the risk ` +
        "of slowed breathing. Confirm the plan with the prescriber.",
      evidence: [cite(opioid[0].item), cite(benzodiazepine[0].item)],
    });
  }
  return checks;
}

function resultsNotCarriedForward(documents: readonly CheckDocument[], labs: readonly LabResult[][]): SafetyCheck[] {
  const checks: SafetyCheck[] = [];
  documents.forEach((document, index) => {
    const other = documents[1 - index];
    const otherLabs = new Set(labs[1 - index].map(({ lab }) => lab));
    const reported = new Set<LabId>();
    for (const result of labs[index]) {
      if (!isOutOfRange(result) || otherLabs.has(result.lab) || reported.has(result.lab)) continue;
      reported.add(result.lab);
      const direction = result.status === "high" ? "high" : result.status === "low" ? "low" : "flagged";
      checks.push({
        kind: "result-not-carried-forward", ruleId: "LAB-CARRY", priority: "medium",
        title: `${result.label} ${direction} in one record, not mentioned in the other`,
        detail: `${document.name} reports ${result.label} ${result.value} (${result.basis}${result.typicalRange ? `; typical ${result.typicalRange}` : ""}). ` +
          `${other.name} does not mention this result. Make sure the next care team knows about it.`,
        evidence: [cite(result)],
      });
    }
  });
  return checks;
}

type RuleContext = {
  conditions: Map<string, CheckEvidence[]>;
  medicationClasses: Map<MedicationClass, CheckEvidence[]>;
  medications: Map<string, CheckEvidence[]>;
  labs: LabResult[];
  followUp: string;
  text: string;
};

type CareRule = {
  id: string;
  gapTitle: string;
  name: string;
  priority: CheckPriority;
  appliesTo: (context: RuleContext) => { label: string; evidence: CheckEvidence[] } | undefined;
  satisfiedBy: (context: RuleContext) => boolean;
  lookedFor: string;
  why: string;
};

const diabetesKeys = ["type-2-diabetes", "type-1-diabetes", "diabetes"];
const mentalHealthKeys = ["depression", "anxiety", "bipolar-disorder", "schizophrenia", "ptsd"];

function condition(...keys: string[]) {
  return (context: RuleContext) => {
    for (const key of keys) {
      const evidence = context.conditions.get(key);
      if (evidence) return { label: evidence[0].sourceText, evidence };
    }
    return undefined;
  };
}

function hasLab(...labs: LabId[]) {
  return (context: RuleContext) => context.labs.some(({ lab }) => labs.includes(lab));
}

const careRules: readonly CareRule[] = [
  {
    id: "GAP-OUD-MEDICATION", gapTitle: "No opioid use disorder treatment medication listed", name: "Opioid use disorder → treatment medication", priority: "high",
    appliesTo: condition("opioid-use-disorder"),
    satisfiedBy: (context) => context.medicationClasses.has("moud"),
    lookedFor: "buprenorphine, methadone, or naltrexone in a medication list",
    why: "The weeks after release carry a much higher risk of overdose. Treatment medication lowers that risk.",
  },
  {
    id: "GAP-OUD-HANDOFF", gapTitle: "No addiction treatment follow-up documented", name: "Opioid use disorder → treatment follow-up", priority: "high",
    appliesTo: condition("opioid-use-disorder"),
    satisfiedBy: (context) => /\b(?:addiction|substance|opioid|bupren|suboxone|methadone|naltrexone|vivitrol|mat|moud|otp|treatment program|recovery|recovery program)\b/i.test(context.followUp),
    lookedFor: "a follow-up with an addiction treatment program or buprenorphine prescriber",
    why: "Without a named treatment provider, a prescription can lapse when the current supply runs out.",
  },
  {
    id: "GAP-DM-A1C", gapTitle: "No A1c result for diabetes", name: "Diabetes → hemoglobin A1c result", priority: "medium",
    appliesTo: condition(...diabetesKeys),
    satisfiedBy: hasLab("hba1c"),
    lookedFor: "a hemoglobin A1c result",
    why: "A1c shows how well blood sugar has been controlled over about three months.",
  },
  {
    id: "GAP-HTN-BP", gapTitle: "No blood pressure reading for hypertension", name: "Hypertension → blood pressure reading", priority: "medium",
    appliesTo: condition("hypertension"),
    satisfiedBy: hasLab("blood-pressure"),
    lookedFor: "a blood pressure reading",
    why: "A recent reading helps the next clinician decide whether the dose is right.",
  },
  {
    id: "GAP-CKD-RENAL", gapTitle: "No kidney function result for kidney disease", name: "Chronic kidney disease → kidney function result", priority: "medium",
    appliesTo: condition("chronic-kidney-disease"),
    satisfiedBy: hasLab("creatinine", "egfr"),
    lookedFor: "a creatinine or eGFR result",
    why: "Kidney function affects which medications and doses are safe.",
  },
  {
    id: "GAP-INSULIN-SUPPLIES", gapTitle: "No glucose monitoring supplies documented for insulin", name: "Insulin → glucose monitoring supplies", priority: "high",
    appliesTo: (context) => {
      const evidence = context.medicationClasses.get("insulin");
      return evidence && { label: evidence[0].sourceText, evidence };
    },
    satisfiedBy: (context) => /\b(?:glucometer|glucose meter|test strips?|lancets?|cgm|continuous glucose monitor|libre|dexcom|blood sugar (?:log|monitoring|checks?))\b/i.test(context.text),
    lookedFor: "a glucose meter, test strips, or continuous glucose monitor",
    why: "Insulin is safest when blood sugar can be checked at home.",
  },
  {
    id: "GAP-HIV-CONTINUITY", gapTitle: "No HIV medication continuity plan documented", name: "HIV → medication continuity", priority: "high",
    appliesTo: condition("hiv"),
    satisfiedBy: (context) => context.medicationClasses.has("antiretroviral") ||
      /\b(?:hiv|infectious disease|id clinic|ryan white)\b/i.test(context.followUp),
    lookedFor: "an HIV medication or an HIV clinic follow-up",
    why: "Missed HIV medication can lead to resistance.",
  },
  {
    id: "GAP-WARFARIN-INR", gapTitle: "No INR monitoring plan for warfarin", name: "Warfarin → INR monitoring", priority: "high",
    appliesTo: (context) => {
      const evidence = context.medications.get("warfarin");
      return evidence && { label: evidence[0].sourceText, evidence };
    },
    satisfiedBy: (context) => hasLab("inr")(context) || /\b(?:inr|anticoagulation clinic|coumadin clinic)\b/i.test(context.followUp),
    lookedFor: "an INR result or an anticoagulation clinic follow-up",
    why: "Warfarin needs regular blood tests to keep the dose safe.",
  },
  {
    id: "GAP-MENTAL-HEALTH", gapTitle: "No behavioral health follow-up documented", name: "Mental health condition → behavioral health follow-up", priority: "medium",
    appliesTo: (context) => condition(...mentalHealthKeys)(context) ?? (() => {
      const evidence = context.medicationClasses.get("antipsychotic");
      return evidence && { label: evidence[0].sourceText, evidence };
    })(),
    satisfiedBy: (context) => /\b(?:psychiatr\w*|behavioral health|mental health|counsel\w*|therap(?:y|ist)|psycholog\w*)\b/i.test(context.followUp),
    lookedFor: "a psychiatry, counseling, or behavioral health follow-up",
    why: "Psychiatric medications and care can lapse at release without a named provider.",
  },
];

function addTo<K>(map: Map<K, CheckEvidence[]>, key: K, evidence: CheckEvidence) {
  const list = map.get(key) ?? [];
  list.push(evidence);
  map.set(key, list);
}

/** Applies the care-gap rules to any number of records. "Gap" means nothing in these records showed what the rule looks for. */
export function evaluateCareRules(documents: readonly CheckDocument[], medications = documents.map(medicationsOf),
  labs = documents.map((document) => document.sections ? extractLabResults(document.id, document.sections) : [])) {
  const context: RuleContext = {
    conditions: new Map(), medicationClasses: new Map(), medications: new Map(),
    labs: labs.flat(), followUp: "", text: "",
  };
  for (const document of documents) {
    for (const item of document.items) {
      if (item.category === "conditions") addTo(context.conditions, conditionKey(item.text), cite(item));
      if (item.category === "follow-up") context.followUp += "\n" + item.text;
    }
    context.text += "\n" + (document.sections?.map(({ text }) => text).join("\n") ?? document.items.map(({ text }) => text).join("\n"));
  }
  for (const list of medications) {
    for (const medication of list) {
      addTo(context.medications, medication.key, cite(medication.item));
      for (const medicationClass of medication.classes) addTo(context.medicationClasses, medicationClass, cite(medication.item));
    }
  }

  const scope = documents.length === 2 ? "either record" : "your records";
  const gaps: SafetyCheck[] = [];
  const rules: RuleResult[] = [];
  for (const rule of careRules) {
    const trigger = rule.appliesTo(context);
    if (!trigger) {
      rules.push({ ruleId: rule.id, name: rule.name, status: "not-applicable", summary: "Does not apply to these records." });
      continue;
    }
    if (rule.satisfiedBy(context)) {
      rules.push({ ruleId: rule.id, name: rule.name, status: "found", summary: `Found ${rule.lookedFor}.` });
      continue;
    }
    rules.push({ ruleId: rule.id, name: rule.name, status: "gap", summary: `No ${rule.lookedFor} found in ${scope}.` });
    gaps.push({
      kind: "care-gap", ruleId: rule.id, priority: rule.priority,
      title: rule.gapTitle,
      detail: `Your records mention ${trigger.label.replace(/^[-*•]\s*/, "")}, but ${documents.length === 2 ? "neither record shows" : "none of them show"} ${rule.lookedFor}. ${rule.why} ` +
        "This may simply be missing from these documents. Ask your care team.",
      evidence: trigger.evidence.slice(0, 2),
    });
  }
  return { gaps, rules };
}

/** Duplicate therapy found within each record, without repeating the same pair from several records. */
export function findDuplicateTherapy(documents: readonly CheckDocument[]) {
  const seen = new Set<string>();
  return documents.flatMap((document) => duplicateTherapy(document, medicationsOf(document))).filter((check) => {
    const key = check.ruleId + check.title + check.detail.replace(/^.*? lists /, "");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function runSafetyChecks(first: CheckDocument, second: CheckDocument) {
  const documents = [first, second] as const;
  const medications = documents.map(medicationsOf);
  const labs = documents.map((document) => document.sections ? extractLabResults(document.id, document.sections) : []);
  const { gaps, rules } = evaluateCareRules(documents, medications, labs);

  const checks: SafetyCheck[] = [
    ...duplicateTherapy(first, medications[0]),
    ...duplicateTherapy(second, medications[1]),
    ...resultsNotCarriedForward(documents, labs),
    ...gaps,
  ];
  const rank = { high: 0, medium: 1 };
  checks.sort((a, b) => rank[a.priority] - rank[b.priority]);
  return { checks, rules, labs: labs.flat(), version: careRulesVersion };
}
