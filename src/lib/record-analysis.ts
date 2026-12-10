// The shared record engine. Every RENEW page reads its information from analyzeRecords():
// the patient's documents in date order, a medical profile, discrepancies with their sources,
// lab trends, care gaps, and transition-of-care needs.
//
// Ground rules:
// - Something missing from a later record is "not listed", never "stopped" or "resolved".
// - Each finding keeps the original source line, document, date, and page.
// - Findings are prompts for professional review. Nothing here diagnoses or changes treatment.

import { conditionKey, findConditionConcept, medicationClasses, medicationKey, type MedicationClass } from "./clinical-concepts.ts";
import { evaluateCareRules, findDuplicateTherapy, type RuleResult, type SafetyCheck } from "./clinical-safety-checks.ts";
import { readMedication } from "./compare-medical-documents.ts";
import { extractMedicalInformation, type ExtractedMedicalItem } from "./extract-medical-information.ts";
import { buildHealthTimeline, extractDocumentDate, type TimelineEntry } from "./health-timeline.ts";
import { extractLabResults, isOutOfRange, type LabId, type LabResult } from "./lab-results.ts";
import { extractRecordDetails, type RecordDetail } from "./record-details.ts";

export type CarePeriod = "before" | "during" | "after";

export type RecordInput = {
  id: string;
  name: string;
  sections: readonly { text: string; pageNumber?: number; method?: "Selectable text" | "OCR" }[];
  /** A date entered by the patient, which overrides the date read from the document. */
  date?: string;
  period?: CarePeriod;
  source?: "upload" | "sample";
};

export type AnalyzedRecord = RecordInput & {
  title: string;
  date?: string;
  dateBasis?: "read from the document" | "entered by you";
  items: ExtractedMedicalItem[];
  details: RecordDetail[];
  labs: LabResult[];
};

export type RecordSource = { documentId: string; documentName: string; date?: string; pageNumber?: number; sourceText: string };

export type DiscrepancyCategory = "medications" | "diagnoses" | "allergies" | "labs" | "follow-up";
export type DiscrepancyType = "conflicting" | "documented-change" | "missing-documentation" | "new-documentation" | "uncertain-extraction";
export type DiscrepancyPriority = "high" | "medium" | "routine";

export type Discrepancy = {
  id: string;
  category: DiscrepancyCategory;
  type: DiscrepancyType;
  priority: DiscrepancyPriority;
  title: string;
  explanation: string;
  whyItMatters: string;
  questions: string[];
  sources: RecordSource[];
};

export const discrepancyCategoryLabels: Record<DiscrepancyCategory, string> = {
  medications: "Medications",
  diagnoses: "Diagnoses",
  allergies: "Allergies",
  labs: "Lab results",
  "follow-up": "Follow-up",
};

export const discrepancyTypeLabels: Record<DiscrepancyType, string> = {
  conflicting: "Conflicting information",
  "documented-change": "Documented change",
  "missing-documentation": "Missing documentation",
  "new-documentation": "Newly documented",
  "uncertain-extraction": "Uncertain extraction",
};

export type ProfileEntry = {
  key: string;
  label: string;
  detail?: string;
  status: "in-latest" | "not-in-latest";
  firstSeen?: string;
  last: RecordSource;
};

export type LabTrend = { lab: LabId; label: string; typicalRange?: string; results: (LabResult & { date?: string; documentName: string })[] };

export type TransitionNeed = { id: string; title: string; detail: string; priority: DiscrepancyPriority; action: { label: string; href: string } };

const dayMs = 24 * 60 * 60 * 1000;
const sameEpisodeDays = 30;
const highRiskClasses = new Set<MedicationClass>(["insulin", "anticoagulant", "moud", "antiretroviral", "antipsychotic", "opioid", "benzodiazepine"]);
const highRiskConditions = new Set(["opioid-use-disorder", "alcohol-use-disorder", "hiv", "type-1-diabetes", "seizure-disorder", "heart-failure", "schizophrenia", "bipolar-disorder"]);

function hashId(prefix: string, identity: string) {
  let hash = BigInt("14695981039346656037");
  for (let index = 0; index < identity.length; index++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(identity.charCodeAt(index))) * BigInt("1099511628211"));
  }
  return prefix + "-" + hash.toString(16).padStart(16, "0");
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function daysApart(a?: string, b?: string) {
  if (!a || !b) return undefined;
  return Math.abs(Date.parse(b) - Date.parse(a)) / dayMs;
}

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
export function formatRecordDate(date?: string) {
  return date ? dateFormat.format(new Date(date + "T00:00:00Z")) : "Date unknown";
}

function analyzeRecord(record: RecordInput): AnalyzedRecord {
  const read = extractDocumentDate(record.sections);
  const title = record.sections.flatMap(({ text }) => text.split(/\r\n|\n|\r/)).map((line) => line.trim()).find(Boolean) ?? record.name;
  return {
    ...record,
    title: title.length > 80 ? record.name : title,
    date: record.date ?? read?.date,
    dateBasis: record.date ? "entered by you" : read ? "read from the document" : undefined,
    items: extractMedicalInformation(record.id, record.sections.map((section) => ({ ...section, method: section.method ?? "Selectable text" }))),
    details: extractRecordDetails(record.id, record.sections),
    labs: extractLabResults(record.id, record.sections),
  };
}

function sourceOf(record: AnalyzedRecord, item: { sourceText: string; pageNumber?: number }): RecordSource {
  return { documentId: record.id, documentName: record.title, date: record.date, pageNumber: item.pageNumber, sourceText: item.sourceText.trim() };
}

function regimen({ strength, frequency }: { strength?: string; frequency?: string }) {
  return [strength, frequency].filter(Boolean).join(" ") || "no dose listed";
}

type KnownMedication = { name: string; strength?: string; frequency?: string; source: RecordSource; firstSeen?: string };
type KnownCondition = { label: string; source: RecordSource; firstSeen?: string };

export function analyzeRecords(inputs: readonly RecordInput[]) {
  const records = inputs.map(analyzeRecord).map((record, order) => ({ record, order }))
    .sort((a, b) => (a.record.date && b.record.date ? a.record.date.localeCompare(b.record.date) : a.record.date ? -1 : b.record.date ? 1 : 0) || a.order - b.order)
    .map(({ record }) => record);

  const discrepancies: Discrepancy[] = [];
  const add = (discrepancy: Omit<Discrepancy, "id">, identity: string) => {
    const id = hashId("disc", identity);
    if (!discrepancies.some((existing) => existing.id === id)) discrepancies.push({ ...discrepancy, id });
  };

  const medications = new Map<string, KnownMedication>();
  const notListedMedications = new Map<string, KnownMedication>();
  const conditions = new Map<string, KnownCondition>();
  const notListedConditions = new Map<string, KnownCondition>();
  const allergens = new Map<string, { label: string; source: RecordSource }>();
  let noKnownAllergies: RecordSource | undefined;
  let medicationListSeen = false;
  let conditionListSeen = false;
  let lastFollowUp: { record: AnalyzedRecord; items: ExtractedMedicalItem[] } | undefined;

  for (const record of records) {
    // ---- Medications ----
    const current = new Map<string, { name: string; strength?: string; frequency?: string; source: RecordSource }>();
    for (const item of record.items) {
      if (item.category !== "medications") continue;
      const medication = readMedication(item);
      if (medication) current.set(medicationKey(medication.name), { ...medication, source: sourceOf(record, item) });
    }
    if (current.size) {
      for (const [key, medication] of current) {
        const name = capitalize(medication.name);
        const known = medications.get(key) ?? notListedMedications.get(key);
        const highRisk = medicationClasses(medication.name).some((medicationClass) => highRiskClasses.has(medicationClass));
        if (known && ((medication.strength && known.strength && medication.strength !== known.strength) ||
          (medication.frequency && known.frequency && medication.frequency !== known.frequency))) {
          const gap = daysApart(known.source.date, record.date);
          const conflicting = gap === undefined || gap <= sameEpisodeDays;
          const before = regimen(known);
          const after = regimen(medication);
          add({
            category: "medications", type: conflicting ? "conflicting" : "documented-change",
            priority: conflicting ? (highRisk ? "high" : "medium") : "routine",
            title: conflicting ? `${name}: records list different doses` : `${name} changed from ${before} to ${after}`,
            explanation: conflicting
              ? `${known.source.documentName} lists ${name} ${before}. ${record.title}, written ${gap === undefined ? "around the same time" : `${Math.round(gap)} days later`}, lists ${after}. No reason for the difference was found in your records.`
              : `Your records show ${name} going from ${before} to ${after} over time. This may be a planned change.`,
            whyItMatters: "Records that list different doses can lead to taking too much or too little of a medicine.",
            questions: conflicting
              ? [`Which dose of ${name} should I take now: ${before} or ${after}?`, `Was the change to ${after} on purpose?`, "Can my records be updated so they match?"]
              : [`Is ${after} still the right dose of ${name} for me?`],
            sources: [known.source, medication.source],
          }, JSON.stringify(["med-regimen", key, known.source.documentId, record.id]));
        } else if (!known && medicationListSeen) {
          add({
            category: "medications", type: "new-documentation", priority: highRisk ? "medium" : "routine",
            title: `${name} newly listed`,
            explanation: `${name} ${regimen(medication)} first appears in ${record.title}. It was not in your earlier medication lists.`,
            whyItMatters: "A new medicine can interact with others or replace something you were taking before.",
            questions: [`Why was ${name} started, and how long should I take it?`, `Does ${name} replace anything I took before?`],
            sources: [medication.source],
          }, JSON.stringify(["med-new", key, record.id]));
        }
      }
      for (const [key, known] of medications) {
        if (current.has(key)) continue;
        const name = capitalize(known.name);
        const highRisk = medicationClasses(known.name).some((medicationClass) => highRiskClasses.has(medicationClass));
        add({
          category: "medications", type: "missing-documentation", priority: highRisk ? "high" : "medium",
          title: `${name} not listed in ${record.title}`,
          explanation: `${name} ${regimen(known)} was listed in ${known.source.documentName}, but it is not in the medication list in ${record.title}. This does not mean it was stopped.`,
          whyItMatters: highRisk
            ? "A gap in this kind of medicine can be dangerous. For buprenorphine or methadone, missed doses raise the risk of withdrawal and overdose."
            : "If a care team does not know you take a medicine, your supply could run out or it could interact with something new.",
          questions: [`Should I still be taking ${name}?`, `If yes, who will prescribe ${name}, and how much do I have left?`],
          sources: [known.source],
        }, JSON.stringify(["med-missing", key, known.source.documentId, record.id]));
        notListedMedications.set(key, known);
        medications.delete(key);
      }
      for (const [key, medication] of current) {
        const previous = medications.get(key) ?? notListedMedications.get(key);
        notListedMedications.delete(key);
        medications.set(key, { name: medication.name, strength: medication.strength ?? previous?.strength,
          frequency: medication.frequency ?? previous?.frequency, source: medication.source, firstSeen: previous?.firstSeen ?? record.date });
      }
      medicationListSeen = true;
    }

    // ---- Diagnoses ----
    const currentConditions = new Map<string, KnownCondition>();
    for (const item of record.items) {
      if (item.category !== "conditions") continue;
      currentConditions.set(conditionKey(item.text), { label: findConditionConcept(item.text)?.label ?? item.text, source: sourceOf(record, item) });
    }
    if (currentConditions.size) {
      for (const [key, condition] of currentConditions) {
        if (!conditions.has(key) && !notListedConditions.has(key) && conditionListSeen) {
          add({
            category: "diagnoses", type: "new-documentation", priority: "routine",
            title: `${condition.label} newly documented`,
            explanation: `${condition.label} first appears in ${record.title}.`,
            whyItMatters: "A new diagnosis may need its own treatment plan and follow-up.",
            questions: [`When was ${condition.label} diagnosed, and what is the plan for it?`],
            sources: [condition.source],
          }, JSON.stringify(["condition-new", key, record.id]));
        }
      }
      for (const [key, known] of conditions) {
        if (currentConditions.has(key)) continue;
        add({
          category: "diagnoses", type: "missing-documentation", priority: highRiskConditions.has(key) ? "high" : "medium",
          title: `${known.label} not listed in ${record.title}`,
          explanation: `${known.label} was documented in ${known.source.documentName}, but ${record.title} does not list it. This does not mean it has resolved.`,
          whyItMatters: "A care team that does not know about a condition may plan care without it.",
          questions: [`Is ${known.label} still one of my diagnoses?`, `Who will manage my ${known.label.toLowerCase()} now?`],
          sources: [known.source],
        }, JSON.stringify(["condition-missing", key, known.source.documentId, record.id]));
        notListedConditions.set(key, known);
        conditions.delete(key);
      }
      for (const [key, condition] of currentConditions) {
        const previous = conditions.get(key) ?? notListedConditions.get(key);
        notListedConditions.delete(key);
        conditions.set(key, { ...condition, firstSeen: previous?.firstSeen ?? record.date });
      }
      conditionListSeen = true;
    }

    // ---- Allergies ----
    const allergyItems = record.items.filter(({ category }) => category === "allergies");
    const statement = allergyItems.find(({ allergyStatement }) => allergyStatement);
    const listed = allergyItems.filter(({ allergyStatement }) => !allergyStatement);
    if (statement && allergens.size) {
      for (const [name, known] of allergens) {
        add({
          category: "allergies", type: "conflicting", priority: "high",
          title: `${capitalize(name)} allergy conflicts with "${statement.text}"`,
          explanation: `${known.source.documentName} documents ${known.label}. ${record.title} records ${statement.text}.`,
          whyItMatters: "If an allergy is missing from a record, a care team could prescribe a medicine that causes a reaction.",
          questions: [`Can you add my ${name} allergy to my chart?`, `Which medicines should I avoid because of my ${name} allergy?`],
          sources: [known.source, sourceOf(record, statement)],
        }, JSON.stringify(["allergy-conflict", name, known.source.documentId, record.id]));
      }
    }
    for (const item of listed) {
      const name = item.text.toLowerCase().split(/\s*\(|\s+-\s+/)[0].trim();
      if (noKnownAllergies && !allergens.has(name)) {
        add({
          category: "allergies", type: "conflicting", priority: "high",
          title: `${capitalize(name)} allergy conflicts with an earlier "No Known Allergies"`,
          explanation: `${noKnownAllergies.documentName} records No Known Allergies. ${record.title} documents ${item.text}.`,
          whyItMatters: "If an allergy is missing from a record, a care team could prescribe a medicine that causes a reaction.",
          questions: [`Can all my records be updated to include my ${name} allergy?`],
          sources: [noKnownAllergies, sourceOf(record, item)],
        }, JSON.stringify(["allergy-conflict-later", name, noKnownAllergies.documentId, record.id]));
      }
      allergens.set(name, { label: item.text, source: sourceOf(record, item) });
    }
    if (statement && !listed.length) noKnownAllergies = sourceOf(record, statement);

    // ---- Follow-up ----
    const followUps = record.items.filter(({ category }) => category === "follow-up");
    if (followUps.length) {
      const gap = lastFollowUp && daysApart(lastFollowUp.record.date, record.date);
      const normalize = (items: ExtractedMedicalItem[]) => items.map(({ text }) => text.toLowerCase().replace(/[.\s]+$/, "")).sort().join("|");
      if (lastFollowUp && (gap === undefined || gap <= sameEpisodeDays) && normalize(lastFollowUp.items) !== normalize(followUps)) {
        const before = lastFollowUp.items.map(({ text }) => text.replace(/\.$/, "")).join("; ");
        const after = followUps.map(({ text }) => text.replace(/\.$/, "")).join("; ");
        add({
          category: "follow-up", type: "conflicting", priority: "medium",
          title: "Follow-up instructions differ",
          explanation: `${lastFollowUp.record.title} says "${before}". ${record.title} says "${after}".`,
          whyItMatters: "Different follow-up instructions can lead to a missed or late appointment.",
          questions: [`When should my next visit be: "${before}" or "${after}"?`, "Who should I see, and can you help me book it?"],
          sources: [...lastFollowUp.items.map((item) => sourceOf(lastFollowUp!.record, item)), ...followUps.map((item) => sourceOf(record, item))],
        }, JSON.stringify(["follow-up", lastFollowUp.record.id, record.id]));
      }
      lastFollowUp = { record, items: followUps };
    }

    // ---- Uncertain extraction ----
    for (const item of record.items) {
      if (!item.reviewReasons.length) continue;
      add({
        category: item.category === "conditions" ? "diagnoses" : item.category === "follow-up" ? "follow-up" : item.category,
        type: "uncertain-extraction", priority: "routine",
        title: `Check this entry: "${item.text.slice(0, 60)}"`,
        explanation: `RENEW could not read this entry with confidence. ${item.reviewReasons.join(" ")}`,
        whyItMatters: "An entry read incorrectly could hide a real difference or create a false one.",
        questions: ["Can you help me check this entry against the original record?"],
        sources: [sourceOf(record, item)],
      }, JSON.stringify(["uncertain", record.id, item.sourceStart, item.text]));
    }
  }

  // ---- Duplicate therapy ----
  for (const check of findDuplicateTherapy(records.map((record) => ({ ...record, name: record.title })))) {
    const record = records.find(({ id }) => id === check.evidence[0]?.documentId);
    if (!record) continue;
    add({
      category: "medications", type: "conflicting", priority: check.priority,
      title: check.title,
      explanation: check.detail,
      whyItMatters: "Two medicines from the same group can add up to too strong an effect or cause side effects.",
      questions: ["Should I be taking both of these medicines?", "If not, which one should I stop, and who will update my records?"],
      sources: check.evidence.map((evidence) => ({ ...evidence, documentName: record.title, date: record.date })),
    }, JSON.stringify(["duplicate", check.ruleId, check.evidence.map(({ documentId, sourceText }) => documentId + sourceText)]));
  }

  // ---- Lab trends and results not carried forward ----
  const trends = new Map<LabId, LabTrend>();
  for (const record of records) {
    for (const result of record.labs) {
      const trend = trends.get(result.lab) ?? { lab: result.lab, label: result.label, typicalRange: result.typicalRange, results: [] };
      trend.results.push({ ...result, date: record.date, documentName: record.title });
      trends.set(result.lab, trend);
    }
  }
  for (const trend of trends.values()) {
    const numeric = trend.results.map((result) => ({ result, value: Number.parseFloat(result.value) })).filter(({ value }) => Number.isFinite(value));
    const first = numeric[0];
    const last = numeric.at(-1);
    if (first && last && first !== last && first.value !== last.value && first.result.date !== last.result.date) {
      const rising = last.value > first.value;
      add({
        category: "labs", type: "documented-change", priority: isOutOfRange(last.result) ? "medium" : "routine",
        title: `${trend.label} ${rising ? "rose" : "fell"} from ${first.result.value} to ${last.result.value}`,
        explanation: `${trend.label} was ${first.result.value} on ${formatRecordDate(first.result.date)} and ${last.result.value} on ${formatRecordDate(last.result.date)}` +
          `${trend.typicalRange ? `. A typical range is ${trend.typicalRange}` : ""}.`,
        whyItMatters: "A result moving out of range over time can mean a treatment plan needs a second look.",
        questions: [`What does the change in my ${trend.label} mean for me?`, `When should my ${trend.label} be checked again?`],
        sources: [first.result, last.result].map((result) => ({
          documentId: result.documentId, documentName: result.documentName, date: result.date, pageNumber: result.pageNumber, sourceText: result.sourceText,
        })),
      }, JSON.stringify(["lab-trend", trend.lab, first.result.documentId, last.result.documentId]));
    }
    const latest = trend.results.at(-1)!;
    const latestIndex = records.findIndex(({ id }) => id === latest.documentId);
    const later = records.slice(latestIndex + 1).filter(({ items }) => items.length);
    if (isOutOfRange(latest) && later.length && trend.lab !== "blood-pressure") {
      const next = later.at(-1)!;
      add({
        category: "labs", type: "missing-documentation", priority: "medium",
        title: `${trend.label} ${latest.value} not mentioned in later records`,
        explanation: `${latest.documentName} reports ${trend.label} ${latest.value} (${latest.basis ?? latest.status}). ${next.title}, your most recent record, does not mention it.`,
        whyItMatters: "An abnormal result that is not passed to your next care team may not get followed up.",
        questions: [`Has my ${trend.label} result of ${latest.value} been reviewed?`, "Do I need any treatment or a repeat test?"],
        sources: [{ documentId: latest.documentId, documentName: latest.documentName, date: latest.date, pageNumber: latest.pageNumber, sourceText: latest.sourceText }],
      }, JSON.stringify(["lab-carry", trend.lab, latest.documentId, next.id]));
    }
  }

  // ---- Missing follow-up in the most recent record ----
  const latestRecord = [...records].reverse().find(({ items }) => items.some(({ category }) => category === "medications" || category === "conditions"));
  if (latestRecord && !latestRecord.items.some(({ category }) => category === "follow-up") &&
    !latestRecord.details.some(({ category }) => category === "appointments")) {
    add({
      category: "follow-up", type: "missing-documentation", priority: "medium",
      title: "No follow-up plan in your most recent record",
      explanation: `${latestRecord.title} does not include follow-up instructions or an appointment.`,
      whyItMatters: "Without a follow-up plan, prescriptions and tests can lapse.",
      questions: ["When should I come back, and who should I see?"],
      sources: [{ documentId: latestRecord.id, documentName: latestRecord.title, date: latestRecord.date, sourceText: latestRecord.title }],
    }, JSON.stringify(["follow-up-missing", latestRecord.id]));
  }

  const priorityRank = { high: 0, medium: 1, routine: 2 };
  discrepancies.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);

  // ---- Profile ----
  const profileOf = <T extends { source: RecordSource; firstSeen?: string }>(active: Map<string, T>, inactive: Map<string, T>,
    label: (value: T) => string, detail?: (value: T) => string): ProfileEntry[] => [
    ...[...active].map(([key, value]) => ({ key, label: label(value), detail: detail?.(value), status: "in-latest" as const, firstSeen: value.firstSeen, last: value.source })),
    ...[...inactive].map(([key, value]) => ({ key, label: label(value), detail: detail?.(value), status: "not-in-latest" as const, firstSeen: value.firstSeen, last: value.source })),
  ];
  const profile = {
    medications: profileOf(medications, notListedMedications, ({ name }) => capitalize(name), (medication) => regimen(medication)),
    conditions: profileOf(conditions, notListedConditions, ({ label }) => label),
    allergies: [...allergens].map(([key, { label, source }]) => ({ key, label: capitalize(label), status: "in-latest" as const, last: source })),
    noKnownAllergies,
    details: records.flatMap((record) => record.details.map((detail) => ({ ...detail, date: record.date, documentName: record.title }))),
  };

  const careRules = evaluateCareRules(records);
  // The timeline reads document dates itself; pass only the dates the patient entered.
  const timeline: TimelineEntry[] = buildHealthTimeline(records.map((record) => ({
    ...record, date: inputs.find(({ id }) => id === record.id)?.date,
  })));

  return {
    records, discrepancies, profile, labTrends: [...trends.values()], timeline,
    careGaps: careRules.gaps, careRules: careRules.rules as RuleResult[],
    transitionNeeds: findTransitionNeeds(records, profile.medications),
  };
}

export type RecordAnalysis = ReturnType<typeof analyzeRecords>;
export type { RuleResult, SafetyCheck };

function findTransitionNeeds(records: readonly AnalyzedRecord[], medications: readonly ProfileEntry[]): TransitionNeed[] {
  if (!records.length) return [];
  const text = records.flatMap(({ sections }) => sections.map(({ text }) => text)).join("\n");
  const needs: TransitionNeed[] = [];
  const onMoud = medications.some(({ label }) => medicationClasses(label).includes("moud"));
  const datedAppointment = records.some(({ details }) => details.some(({ category, text: detail }) => category === "appointments" && /\d/.test(detail)));
  if (!datedAppointment) {
    needs.push({ id: "appointment", priority: "high", title: "No appointment with a date in your records",
      detail: "Your records give follow-up timing, but no booked appointment. A booked first visit is one of the best protections after release.",
      action: { label: "Find a clinic in CareRoute", href: "/careroute#care-route" } });
  }
  if (!/\bpharmacy\b/i.test(text)) {
    needs.push({ id: "pharmacy", priority: onMoud ? "high" : "medium", title: "No pharmacy named in your records",
      detail: "Knowing which pharmacy will fill your prescriptions helps avoid a gap in medicine.",
      action: { label: "Find a pharmacy in CareRoute", href: "/careroute#care-route" } });
  }
  if (!/\b(?:medicaid|insurance|insured|coverage|medicare)\b/i.test(text)) {
    needs.push({ id: "insurance", priority: "medium", title: "No insurance or Medicaid information in your records",
      detail: "Many states let people apply for Medicaid before or right after release. Coverage affects where you can get care and prescriptions.",
      action: { label: "Add it to your reentry plan", href: "/reentry-plan" } });
  }
  if (!/\b(?:refills?|days? supply|bridge supply|supply of)\b/i.test(text)) {
    needs.push({ id: "supply", priority: onMoud ? "high" : "medium", title: "No medication supply or refill information",
      detail: onMoud
        ? "Your records do not say how much medicine you left with or when refills are due. This matters most for buprenorphine or methadone."
        : "Your records do not say how much medicine you left with or when refills are due.",
      action: { label: "Track your supply in CareRoute", href: "/careroute#care-route" } });
  }
  const latestLabDate = records.filter(({ labs, date }) => date && labs.some((lab) => lab.lab !== "blood-pressure")).map(({ date }) => date!).sort().at(-1);
  const latestDate = records.map(({ date }) => date).filter(Boolean).sort().at(-1);
  if (!latestLabDate || (latestDate && (daysApart(latestLabDate, latestDate) ?? 0) > 365)) {
    needs.push({ id: "labs", priority: "medium", title: latestLabDate ? "No lab results from the past year" : "No lab results in your records",
      detail: "Recent lab results help a new clinician pick up your care without repeating tests.",
      action: { label: "Add it to your visit questions", href: "/visit-prep" } });
  }
  if (!records.some(({ title, name }) => /\b(?:release|discharge)\b/i.test(title + " " + name))) {
    needs.push({ id: "release-summary", priority: "medium", title: "No release or discharge summary uploaded",
      detail: "A release summary usually lists your medicines and follow-up plan at the time you left.",
      action: { label: "Upload it in My Documents", href: "/handoff-intelligence" } });
  }
  return needs;
}
