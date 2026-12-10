import { conditionKey, findConditionConcept, findMedicationConcept, medicationKey } from "./clinical-concepts.ts";
import type { ExtractedMedicalItem } from "./extract-medical-information";

type Category = ExtractedMedicalItem["category"];
type FindingType = "direct-conflict" | "different-value" | "present-in-one";

export type ComparisonDocument = {
  id: string;
  name: string;
  items: readonly ExtractedMedicalItem[];
};

type DocumentEvidence = {
  documentId: string;
  items: readonly ExtractedMedicalItem[];
};

export type ComparisonFinding = {
  category: Category;
  type: FindingType;
  description: string;
  document1: DocumentEvidence;
  document2: DocumentEvidence;
};

export type MatchedConcept = {
  category: "conditions" | "medications";
  concept: string;
  /** The wording found in each document. */
  wording: [string[], string[]];
};

type DocumentCoverage = {
  documentId: string;
  unavailable: Category[];
  uncertain: Category[];
};

const categories: Category[] = ["conditions", "medications", "allergies", "follow-up"];

function normalize(text: string) {
  return text.normalize("NFKC").toLowerCase()
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.;:]+$/, "")
    .trim();
}

const qualifiedWording = /\b(?:possible|possibly|probable|suspect(?:ed)?|unknown|uncertain|unclear|unconfirmed|questionable|rule out|denies|negative for|not taking|reported by)\b|\?/i;
const nonEntry = /^(?:none\b|no\b|n\/a\b|not\b|see\b|refer\b|per\b|unable\b|unavailable\b|undocumented\b)/i;

function isComparable(item: ExtractedMedicalItem) {
  if (item.allergyStatement) return true;
  const text = normalize(item.text);
  return Boolean(text) && !nonEntry.test(text) && !qualifiedWording.test(text);
}

const strengthPattern = /(?<![\w.])(\d+(?:\.\d+)?|\.\d+)\s*(mcg|μg|mg|g|ml|iu|units?)\b(?:\s*\/\s*(?:(\d+(?:\.\d+)?|\.\d+)\s*)?(ml|mg|g|units?)\b)?/;
const frequencyPattern = /(?<![\p{L}\p{N}./-])((?:b\.?i\.?d|t\.?i\.?d|q\.?i\.?d|q\.?d|q\.?h\.?s)\.?|q\s*12\s*h\.?|(?:once|twice|(?:two|three|four|\d+) times)[ -]+(?:daily|weekly|(?:a|per) (?:day|week))|every \d+ hours?|daily|weekly|nightly|at bedtime|as needed)(?![\p{L}\p{N}/-])([\s,.]+(?:as needed|prn)\b)?/gu;
const frequencyAliases: Readonly<Record<string, string>> = {
  bid: "twice daily",
  tid: "three times daily",
  qid: "four times daily",
  qd: "daily",
  qhs: "nightly",
  q12h: "every 12 hours",
  "every 12 hour": "every 12 hours",
  "at bedtime": "nightly",
};
const routePattern = /\b(?:by mouth|orally|intravenously|intramuscularly|subcutaneously|topically)\b/;
const historicalMedication = /\b(?:previous(?:ly)?|former(?:ly)?|historical|history of|(?:past|prior) use of|discontinued|stopped|held|used to|no longer|not taking)\b/;
const scheduleSeparators = /[\s,;:.()[\]]/g;

type Medication = { name: string; strength?: string; frequency?: string; item: ExtractedMedicalItem };

export function readMedication(item: ExtractedMedicalItem): Medication | undefined {
  const text = normalize(item.text);
  if (nonEntry.test(text) || historicalMedication.test(text)) return undefined;

  const strength = strengthPattern.exec(text);
  const route = routePattern.exec(text);
  const regimenStart = Math.min(strength?.index ?? text.length, route?.index ?? text.length);
  const scheduleMatches = [...text.matchAll(frequencyPattern)];
  // A schedule on its own is not a medication name. Do not attach it across lines.
  if (scheduleMatches[0]?.index === 0 && regimenStart === text.length) return undefined;
  const frequencies = scheduleMatches.filter(({ index }) =>
    regimenStart < text.length ? index >= regimenStart : index > 0);
  const [frequency] = frequencies;
  const beforeFrequency = text.slice(regimenStart, frequency?.index)
    .replace(strengthPattern, "").replace(routePattern, "").replace(scheduleSeparators, "");
  const afterFrequency = frequency ? text.slice(frequency.index + frequency[0].length).replace(routePattern, "").trim() : "";
  // Compare one explicit schedule. Leave alternatives, tapers, and other qualified schedules unknown.
  const clearFrequency = frequencies.length === 1 &&
    /^(?:po|oral)?$/.test(beforeFrequency) &&
    /^[\s,;:.)\]]*(?:(?:po|oral)\b[\s,;:.)\]]*)?(?:for \d+ (?:days?|weeks?)[\s,;:.)\]]*)?$/.test(afterFrequency) &&
    !/\b(?:not|never|except)\b/.test(text);
  if (frequency && regimenStart === text.length && !clearFrequency) return undefined;

  const nameEnd = Math.min(regimenStart, frequency?.index ?? text.length);
  const nameText = text.slice(0, nameEnd).replace(/[\s:,([;-]+$/, "");
  const name = regimenStart === text.length && clearFrequency
    ? nameText.replace(/\s+(?:po|oral)$/, "")
    : nameText;

  // Only match a recognizable name portion. Leave narrative or ambiguous entries for review.
  if ((strength && /\d\s*[-/]\s*$/.test(text.slice(0, strength.index))) ||
    !/^[\p{L}][\p{L}\p{N} '-]*$/u.test(name) ||
    name.split(" ").length > 6 ||
    /^(?:continue|resume|start|stop|hold|increase|decrease|take|patient|medications?)\b/.test(name)) {
    return undefined;
  }

  let strengthValue: string | undefined;
  if (strength) {
    const [, amount, unit, denominator, denominatorUnit] = strength;
    const normalizeUnit = (value: string) => value.replace(/^μg$/, "mcg").replace(/^units$/, "unit");
    strengthValue = Number(amount) + " " + normalizeUnit(unit);
    if (denominatorUnit) {
      strengthValue += "/" + (denominator ? Number(denominator) + " " : "") + normalizeUnit(denominatorUnit);
    }
  }

  const [, schedule, asNeeded] = clearFrequency && frequency ? frequency : [];
  const frequencyKey = schedule?.replace(/[.]/g, "").replace(/^q\s*12\s*h$/, "q12h");
  const frequencyValue = frequencyKey && (frequencyAliases[frequencyKey] ?? frequencyKey
    .replace(/-/g, " ")
    .replace(/\b(?:a|per) day\b/g, "daily")
    .replace(/\b(?:a|per) week\b/g, "weekly")
    .replace(/\b(?:once|1 times) (daily|weekly)\b/g, "$1")
    .replace(/\b(?:two|2) times (daily|weekly)\b/g, "twice $1")
    .replace(/\b3 times (daily|weekly)\b/g, "three times $1")
    .replace(/\b4 times (daily|weekly)\b/g, "four times $1"));

  return { name, strength: strengthValue, frequency: frequencyValue && asNeeded
    ? frequencyValue + " as needed"
    : frequencyValue, item };
}

type Allergen = { name: string; reaction?: string; item: ExtractedMedicalItem };

function readAllergen(item: ExtractedMedicalItem): Allergen | undefined {
  const text = normalize(item.text);
  const [name, reaction] = text.split(/\s*\(|\s+-\s+/, 2);
  if (!/^[\p{L}][\p{L}\p{N} '-]*$/u.test(name) || name.split(" ").length > 5 ||
    /^(?:patient|allergy|allergies|allergic|see|refer)\b/.test(name)) return undefined;

  return { name: name.trim(), reaction: reaction?.replace(/\)$/, "").trim(), item };
}

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

function prepareDocument(document: ComparisonDocument) {
  const usable = document.items.filter((item) => item.documentId === document.id && isComparable(item));
  const uncertain = new Set<Category>();
  for (const item of document.items) {
    if (item.documentId !== document.id || !isComparable(item) || item.reviewReasons.length) {
      uncertain.add(item.category);
    }
  }

  const medications = usable.filter(({ category }) => category === "medications").flatMap((item) => {
    const medication = readMedication(item);
    if (!medication) uncertain.add("medications");
    return medication ? [medication] : [];
  });
  const allergyItems = usable.filter(({ category }) => category === "allergies");
  const noKnownAllergies = allergyItems.filter(({ allergyStatement }) => allergyStatement === "no-known-allergies");
  const allergens = allergyItems.filter(({ allergyStatement }) => !allergyStatement).flatMap((item) => {
    const allergen = readAllergen(item);
    if (!allergen) uncertain.add("allergies");
    return allergen ? [allergen] : [];
  });
  if (noKnownAllergies.length && allergens.length) uncertain.add("allergies");

  const grouped = groupBy(usable, ({ category }) => category);
  if (!medications.length) grouped.delete("medications");
  if (!allergens.length && !allergyItems.some(({ allergyStatement }) => allergyStatement)) {
    grouped.delete("allergies");
  }

  return {
    conditions: groupBy(grouped.get("conditions") ?? [], ({ text }) => conditionKey(normalize(text))),
    medications: groupBy(medications, ({ name }) => medicationKey(name)),
    allergens: groupBy(allergens, ({ name }) => name),
    noKnownAllergies,
    followUp: groupBy(grouped.get("follow-up") ?? [], ({ text }) => normalize(text)),
    unavailable: categories.filter((category) => !grouped.has(category)),
    uncertain,
  };
}

export function compareMedicalDocuments(first: ComparisonDocument, second: ComparisonDocument) {
  if (first.id === second.id) throw new Error("Select two different documents.");
  const left = prepareDocument(first);
  const right = prepareDocument(second);
  const findings: ComparisonFinding[] = [];

  function addFinding(
    category: Category,
    type: FindingType,
    description: string,
    firstItems: readonly ExtractedMedicalItem[],
    secondItems: readonly ExtractedMedicalItem[],
  ) {
    findings.push({
      category, type, description,
      document1: { documentId: first.id, items: firstItems },
      document2: { documentId: second.id, items: secondItems },
    });
  }

  for (const name of new Set([...left.conditions.keys(), ...right.conditions.keys()])) {
    const a = left.conditions.get(name) ?? [];
    const b = right.conditions.get(name) ?? [];
    if (a.length && b.length) continue;
    addFinding("conditions", "present-in-one", "This condition was identified in only one document.", a, b);
  }

  for (const name of new Set([...left.medications.keys(), ...right.medications.keys()])) {
    const a = left.medications.get(name) ?? [];
    const b = right.medications.get(name) ?? [];
    if (!a.length || !b.length) {
      addFinding("medications", "present-in-one", "This medication was identified in only one document.", a.map(({ item }) => item), b.map(({ item }) => item));
      continue;
    }

    const signatures = (entries: Medication[]) => new Set(entries.map(({ strength, frequency }) => JSON.stringify([strength, frequency])));
    const aValues = signatures(a);
    const bValues = signatures(b);
    if (aValues.size > 1 || bValues.size > 1) {
      if ([...aValues].some((value) => !bValues.has(value)) || [...bValues].some((value) => !aValues.has(value))) {
        left.uncertain.add("medications");
        right.uncertain.add("medications");
      }
      continue;
    }

    const strengthDiffers = Boolean(a[0].strength && b[0].strength && a[0].strength !== b[0].strength);
    const frequencyDiffers = Boolean(a[0].frequency && b[0].frequency && a[0].frequency !== b[0].frequency);
    if (Boolean(a[0].strength) !== Boolean(b[0].strength) || Boolean(a[0].frequency) !== Boolean(b[0].frequency)) {
      left.uncertain.add("medications");
      right.uncertain.add("medications");
    }
    if (strengthDiffers || frequencyDiffers) {
      const fields = strengthDiffers && frequencyDiffers ? "strength and frequency" : strengthDiffers ? "strength" : "frequency";
      addFinding("medications", "different-value", "The records document a different " + fields + " for this medication.", a.map(({ item }) => item), b.map(({ item }) => item));
    }
  }

  if (left.noKnownAllergies.length && !left.allergens.size && !right.noKnownAllergies.length) {
    for (const entries of right.allergens.values()) {
      addFinding("allergies", "direct-conflict", "One record explicitly states No Known Allergies. The other documents this allergen.", left.noKnownAllergies, entries.map(({ item }) => item));
    }
  }
  if (right.noKnownAllergies.length && !right.allergens.size && !left.noKnownAllergies.length) {
    for (const entries of left.allergens.values()) {
      addFinding("allergies", "direct-conflict", "One record explicitly states No Known Allergies. The other documents this allergen.", entries.map(({ item }) => item), right.noKnownAllergies);
    }
  }
  for (const [name, a] of left.allergens) {
    const b = right.allergens.get(name);
    if (!b) continue;
    const aReactions = new Set(a.flatMap(({ reaction }) => reaction ? [reaction] : []));
    const bReactions = new Set(b.flatMap(({ reaction }) => reaction ? [reaction] : []));
    if (aReactions.size === 1 && bReactions.size === 1 && [...aReactions].some((reaction) => !bReactions.has(reaction))) {
      addFinding("allergies", "different-value", "The records document different reactions for this allergen.", a.map(({ item }) => item), b.map(({ item }) => item));
    }
  }

  const firstFollowUp = [...left.followUp].flatMap(([key, items]) => right.followUp.has(key) ? [] : items);
  const secondFollowUp = [...right.followUp].flatMap(([key, items]) => left.followUp.has(key) ? [] : items);
  if (firstFollowUp.length || secondFollowUp.length) {
    const both = firstFollowUp.length > 0 && secondFollowUp.length > 0;
    addFinding("follow-up", both ? "different-value" : "present-in-one",
      both ? "The records document different follow-up instructions or timing." : "These follow-up instructions were identified in only one document.",
      firstFollowUp, secondFollowUp);
  }

  // Entries recorded with different wording that were compared as one clinical concept.
  const matchedConcepts: MatchedConcept[] = [];
  const addMatches = (category: "conditions" | "medications", a: Map<string, readonly { text: string }[]>, b: Map<string, readonly { text: string }[]>,
    labelOf: (key: string) => string | undefined) => {
    for (const [key, firstEntries] of a) {
      const secondEntries = b.get(key);
      if (!secondEntries) continue;
      const firstWording = [...new Set(firstEntries.map(({ text }) => text.trim()))];
      const secondWording = [...new Set(secondEntries.map(({ text }) => text.trim()))];
      const same = (x: string, y: string) => normalize(x) === normalize(y);
      if (firstWording.every((x) => secondWording.some((y) => same(x, y)))) continue;
      matchedConcepts.push({ category, concept: labelOf(key) ?? key, wording: [firstWording, secondWording] });
    }
  };
  addMatches("conditions", left.conditions, right.conditions, (key) => findConditionConcept(key)?.label ??
    findConditionConcept(left.conditions.get(key)?.[0]?.text ?? "")?.label);
  const medicationNames = (entries: Map<string, Medication[]>) =>
    new Map([...entries].map(([key, list]) => [key, list.map(({ name }) => ({ text: name }))]));
  addMatches("medications", medicationNames(left.medications), medicationNames(right.medications),
    (key) => findMedicationConcept(key)?.generic);

  const coverage: DocumentCoverage[] = [
    { documentId: first.id, unavailable: left.unavailable, uncertain: [...left.uncertain] },
    { documentId: second.id, unavailable: right.unavailable, uncertain: [...right.uncertain] },
  ];
  return { findings, coverage, matchedConcepts };
}
