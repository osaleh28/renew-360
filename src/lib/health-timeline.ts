// Builds a dated health history from several records and notes what changed between them.
// A medication or condition missing from a later record is reported as "not listed", never as stopped or resolved.

import { conditionKey, findConditionConcept, medicationKey } from "./clinical-concepts.ts";
import { readMedication } from "./compare-medical-documents.ts";
import type { ExtractedMedicalItem } from "./extract-medical-information";
import { extractLabResults, isOutOfRange, type LabResult } from "./lab-results.ts";

type TimelineItem = Pick<ExtractedMedicalItem, "category" | "text" | "sourceText" | "documentId" | "allergyStatement">;

export type TimelineDocument = {
  id: string;
  name: string;
  items: readonly TimelineItem[];
  sections: readonly { text: string; pageNumber?: number }[];
  /** A date entered by the patient. Overrides a date read from the document. */
  date?: string;
};

/** What still has to happen: a professional should verify it, or nobody knows whether a follow-up happened. */
export type TimelineEventStatus = "needs-verification" | "completion-unknown";

export type TimelineEvent = {
  kind: "first-listed" | "changed" | "not-listed" | "lab" | "allergy-conflict" | "follow-up";
  category: "medications" | "conditions" | "allergies" | "labs" | "follow-up";
  /** A short heading, such as "Lisinopril dose changed". */
  title: string;
  /** What was documented. */
  text: string;
  /** Why it matters, in plain words. */
  why: string;
  status?: TimelineEventStatus;
  attention: boolean;
  sourceText?: string;
};

const shortDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

export type TimelineEntry = {
  documentId: string;
  name: string;
  date?: string;
  dateBasis?: "read from the document" | "entered by you";
  dateSource?: string;
  conditions: string[];
  medications: string[];
  events: TimelineEvent[];
};

const monthNames = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const monthPattern = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const dateLabel = /\b(?:date of (?:service|visit|release|discharge|admission|report|collection)|(?:release|discharge|visit|service|admission|report|collection|encounter|exam)\s+date|date)\s*:\s*(.+)$/im;

function isoDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || year < 1950 || year > 2100) return undefined;
  return date.toISOString().slice(0, 10);
}

export function parseDate(text: string) {
  const value = text.trim();
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(value);
  if (match) return isoDate(Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/.exec(value);
  if (match) {
    const year = Number(match[3]) < 100 ? 2000 + Number(match[3]) : Number(match[3]);
    return isoDate(year, Number(match[1]), Number(match[2]));
  }
  match = new RegExp("^" + monthPattern + "\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b", "i").exec(value);
  if (match) {
    const month = monthNames.findIndex((name) => name.startsWith(match![1].toLowerCase().slice(0, 3))) + 1;
    return isoDate(Number(match[3]), month, Number(match[2]));
  }
  return undefined;
}

/** The first labeled date in a document, such as "Date of service: January 8, 2024". */
/**
 * The date a record was written, from a labeled line such as "Date of service: August 22, 2024".
 * A date after today is skipped: a record cannot be written in the future, so it is most likely an
 * appointment or a misread. With no usable date, the patient is asked to add one.
 */
export function extractDocumentDate(sections: readonly { text: string }[], today = new Date().toISOString().slice(0, 10)) {
  for (const { text } of sections) {
    for (const line of text.split(/\r\n|\n|\r/)) {
      const match = dateLabel.exec(line);
      const date = match && parseDate(match[1]);
      if (date && date <= today) return { date, sourceText: line.trim() };
    }
  }
  return undefined;
}

type KnownMedication = { name: string; strength?: string; frequency?: string; documentName: string; date?: string };

function regimen({ strength, frequency }: { strength?: string; frequency?: string }) {
  return [strength, frequency].filter(Boolean).join(" ");
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function allergenName(text: string) {
  return text.toLowerCase().split(/\s*\(|\s+-\s+/)[0].trim();
}

export function buildHealthTimeline(documents: readonly TimelineDocument[]): TimelineEntry[] {
  const dated = documents.map((document, order) => {
    const read = extractDocumentDate(document.sections);
    const date = document.date ?? read?.date;
    return { document, order, date, read };
  }).sort((a, b) => (a.date && b.date ? a.date.localeCompare(b.date) : a.date ? -1 : b.date ? 1 : 0) || a.order - b.order);

  const medications = new Map<string, KnownMedication>();
  const conditions = new Map<string, { label: string; documentName: string }>();
  const allergens = new Map<string, { label: string; documentName: string }>();
  const previousLabs = new Map<string, { value: string; date?: string }>();
  const entries: TimelineEntry[] = [];

  for (const { document, date, read } of dated) {
    const events: TimelineEvent[] = [];
    const items = document.items.filter(({ documentId }) => documentId === document.id);

    const currentMedications = new Map<string, { name: string; strength?: string; frequency?: string; item: TimelineItem }>();
    for (const item of items) {
      if (item.category !== "medications") continue;
      const medication = readMedication(item as ExtractedMedicalItem);
      if (medication) currentMedications.set(medicationKey(medication.name), { ...medication, item });
    }
    for (const [key, medication] of currentMedications) {
      const known = medications.get(key);
      const label = capitalize(medication.name);
      if (!known) {
        events.push({ kind: "first-listed", category: "medications", title: `${label} first listed`,
          text: `${label} ${regimen(medication)} first listed`.replace(/\s+/g, " "), attention: false, sourceText: medication.item.sourceText,
          why: "A medicine in your records for the first time. Make sure every care team knows you take it." });
      } else if ((medication.strength && known.strength && medication.strength !== known.strength) ||
        (medication.frequency && known.frequency && medication.frequency !== known.frequency)) {
        events.push({
          kind: "changed", category: "medications", attention: true, status: "needs-verification", sourceText: medication.item.sourceText,
          title: `${label} dose changed`,
          text: `${label} changed from ${regimen(known)} to ${regimen(medication)} (previously in ${known.documentName})`,
          why: "No reason for the change was found in this record. Ask your clinician which dose is intended.",
        });
      }
    }
    if (currentMedications.size) {
      for (const [key, known] of medications) {
        if (currentMedications.has(key)) continue;
        events.push({ kind: "not-listed", category: "medications", attention: true, status: "needs-verification",
          title: `${capitalize(known.name)} not listed`,
          text: `${capitalize(known.name)} not listed (last listed in ${known.documentName}). Not listed does not mean stopped.`,
          why: `Its absence from this record does not mean it was stopped. Ask whether you should still take ${capitalize(known.name)}.` });
        medications.delete(key);
      }
    }
    for (const [key, medication] of currentMedications) {
      medications.set(key, { name: medication.name, strength: medication.strength ?? medications.get(key)?.strength,
        frequency: medication.frequency ?? medications.get(key)?.frequency, documentName: document.name, date });
    }

    const currentConditions = new Map<string, { label: string; item: TimelineItem }>();
    for (const item of items) {
      if (item.category !== "conditions") continue;
      currentConditions.set(conditionKey(item.text), { label: findConditionConcept(item.text)?.label ?? item.text, item });
    }
    for (const [key, condition] of currentConditions) {
      if (!conditions.has(key)) {
        events.push({ kind: "first-listed", category: "conditions", title: `${condition.label} documented`,
          text: `${condition.label} first documented`, attention: false, sourceText: condition.item.sourceText,
          why: "A diagnosis in your records. It may need its own treatment plan and follow-up." });
      }
    }
    if (currentConditions.size) {
      for (const [key, known] of conditions) {
        if (currentConditions.has(key)) continue;
        events.push({ kind: "not-listed", category: "conditions", attention: true, status: "needs-verification",
          title: `${known.label} not documented`,
          text: `${known.label} not listed (documented in ${known.documentName}). Not listed does not mean resolved.`,
          why: `The absence of ${known.label.toLowerCase()} from this record does not mean the diagnosis has resolved.` });
        conditions.delete(key);
      }
    }
    for (const [key, condition] of currentConditions) conditions.set(key, { label: condition.label, documentName: document.name });

    const allergyItems = items.filter(({ category }) => category === "allergies");
    const noKnown = allergyItems.find(({ allergyStatement }) => allergyStatement);
    if (noKnown && allergens.size) {
      for (const known of allergens.values()) {
        events.push({ kind: "allergy-conflict", category: "allergies", attention: true, status: "needs-verification", sourceText: noKnown.sourceText,
          title: "Allergy records conflict",
          text: `Records ${noKnown.text}, but a ${capitalize(known.label)} allergy was documented in ${known.documentName}`,
          why: "If an allergy is missing from a record, a care team could prescribe a medicine that causes a reaction." });
      }
    }
    for (const item of allergyItems) {
      if (item.allergyStatement) continue;
      const name = allergenName(item.text);
      if (!allergens.has(name)) {
        events.push({ kind: "first-listed", category: "allergies", title: `${capitalize(name)} allergy documented`,
          text: `${capitalize(item.text)} allergy documented`, attention: false, sourceText: item.sourceText,
          why: "Every care team should know about this allergy before prescribing." });
      }
      allergens.set(name, { label: name, documentName: document.name });
    }

    const labs: LabResult[] = extractLabResults(document.id, document.sections);
    for (const lab of labs) {
      const previous = previousLabs.get(lab.lab);
      previousLabs.set(lab.lab, { value: lab.value, date });
      if (!isOutOfRange(lab)) continue;
      events.push({ kind: "lab", category: "labs", attention: true, status: "needs-verification", sourceText: lab.sourceText,
        title: `${lab.label}: ${lab.value}`,
        text: `${lab.label} ${lab.value} (${lab.status === "flagged" ? "flagged" : lab.status}${lab.typicalRange ? `; typical ${lab.typicalRange}` : ""})`,
        why: `${previous ? `Previous ${lab.label} was ${previous.value}${previous.date ? ` on ${shortDate.format(new Date(previous.date + "T00:00:00Z"))}` : ""}. ` : ""}` +
          "This result is outside the typical range. Ask what it means and when it should be checked again." });
    }

    for (const item of items) {
      if (item.category !== "follow-up") continue;
      events.push({ kind: "follow-up", category: "follow-up", attention: false, status: "completion-unknown", sourceText: item.sourceText,
        title: "Follow-up recommended", text: item.text,
        why: "Your records do not show whether this happened. Check that it was scheduled, or ask for it at your next visit." });
    }

    entries.push({
      documentId: document.id, name: document.name, date,
      dateBasis: document.date ? "entered by you" : read ? "read from the document" : undefined,
      dateSource: document.date ? undefined : read?.sourceText,
      conditions: [...currentConditions.values()].map(({ label }) => label),
      medications: [...currentMedications.values()].map((medication) => `${capitalize(medication.name)} ${regimen(medication)}`.trim()),
      events,
    });
  }
  return entries;
}
