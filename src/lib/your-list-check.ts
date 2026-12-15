// "Your list vs. your records": compares what the patient entered on Home (Manage My Information)
// with what the uploaded records show. Plain rules, no AI.
//
// Ground rules, the same as the record engine:
// - A difference is a question for a professional, never a sign of which side is right.
// - "Your most recent record" means the latest record that has a medication or condition list.
// - Nothing is compared until the patient has entered something or checked "None".
// - "Not sure / Unknown" means the patient does not know, so nothing is missing from their list.

import { conditionKey, findConditionConcept, medicationClasses, medicationKey } from "./clinical-concepts.ts";
import { readMedication } from "./compare-medical-documents.ts";
import type { ExtractedMedicalItem } from "./extract-medical-information.ts";
import {
  formatRecordDate, hashId, highRiskClasses, highRiskConditions,
  type Discrepancy, type ProfileEntry, type RecordAnalysis, type RecordSource,
} from "./record-analysis.ts";

export type ListChoice = "none" | "unknown";

export type EnteredHealthInformation = {
  medications: readonly { name: string; strength?: string; frequency?: string }[];
  medicationsStatus?: ListChoice;
  conditions: readonly string[];
  conditionsStatus?: ListChoice;
  allergies: readonly { allergen: string; reaction?: string }[];
  allergiesStatus?: ListChoice;
};

/** How one item the patient entered compares with the records. */
export type EnteredMatch = "matches" | "differs" | "not-in-records";

export const enteredMatchLabels: Record<EnteredMatch, string> = {
  matches: "Matches your records",
  differs: "Differs from your records",
  "not-in-records": "Not found in your records",
};

export type YourListCheck = {
  discrepancies: Discrepancy[];
  medications: EnteredMatch[];
  conditions: EnteredMatch[];
  allergies: EnteredMatch[];
};

/** The source shown for the patient's own side of a difference. */
export const yourListDocumentId = "your-list";

function yourList(sourceText: string): RecordSource {
  return { documentId: yourListDocumentId, documentName: "Your list on Home", sourceText };
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Reads an entered medication the same way a record line is read, so "20mg" and "20 mg" compare equal. */
function readEntered({ name, strength, frequency }: EnteredHealthInformation["medications"][number]) {
  const text = [name, strength, frequency].filter((part) => part?.trim()).join(" ").trim();
  const read = readMedication({ text } as ExtractedMedicalItem);
  return { text, name: read?.name ?? name.trim().toLowerCase(), strength: read?.strength, frequency: read?.frequency };
}

function regimen({ strength, frequency }: { strength?: string; frequency?: string }) {
  return [strength, frequency].filter(Boolean).join(" ");
}

function recordSide(entry: ProfileEntry) {
  return `${entry.last.documentName} (${formatRecordDate(entry.last.date)})`;
}

/** The first word or two of an allergy, lowercased, for matching "Penicillin (rash)" with "penicillin". */
function allergenKey(text: string) {
  return text.toLowerCase().split(/\s*\(|\s+-\s+|,/)[0].trim();
}

function sameAllergen(a: string, b: string) {
  const [x, y] = [allergenKey(a), allergenKey(b)];
  return x === y || x.includes(y) || y.includes(x);
}

export function checkYourList(analysis: RecordAnalysis, entered: EnteredHealthInformation): YourListCheck {
  const discrepancies: Discrepancy[] = [];
  const add = (discrepancy: Omit<Discrepancy, "id" | "type">, identity: unknown[]) => {
    const id = hashId("disc", JSON.stringify(["your-list", ...identity]));
    if (!discrepancies.some((existing) => existing.id === id)) discrepancies.push({ ...discrepancy, type: "your-list", id });
  };
  const { profile } = analysis;

  // ---- Medications ----
  const medicationMatches = entered.medications.map((medication): EnteredMatch => {
    const mine = readEntered(medication);
    const key = medicationKey(mine.name);
    const record = profile.medications.find((entry) => entry.key === key);
    // A brand typed on Home (Suboxone) is named as the records name it (Buprenorphine-naloxone).
    const name = record?.label ?? capitalize(mine.name);
    const highRisk = medicationClasses(mine.name).some((medicationClass) => highRiskClasses.has(medicationClass));
    if (!record) {
      add({
        category: "medications", priority: highRisk ? "medium" : "routine",
        title: `${name} is on your list but not in your records`,
        explanation: `You entered ${mine.text} on Home. None of your uploaded records lists ${name}.`,
        whyItMatters: "A care team that does not know you take a medicine could prescribe something that interacts with it.",
        questions: [`Can ${name} be added to my records?`, `Is ${name} still right for me?`],
        sources: [yourList(mine.text)],
      }, ["med-not-in-records", key]);
      return "not-in-records";
    }
    const doseDiffers = (mine.strength && record.strength && mine.strength !== record.strength) ||
      (mine.frequency && record.frequency && mine.frequency !== record.frequency);
    const theirs = regimen(record) || "no dose listed";
    if (doseDiffers) {
      const yours = regimen(mine) || "no dose listed";
      add({
        category: "medications", priority: highRisk ? "high" : "medium",
        title: `${name}: your list says ${yours}, your records say ${theirs}`,
        explanation: `You entered ${mine.text} on Home. ${recordSide(record)} lists ${name} ${theirs}` +
          `${record.status === "not-in-latest" ? ", and your most recent record does not list it at all" : ""}.`,
        whyItMatters: "If you and your care team have different doses written down, you could take too much or too little.",
        questions: [`Which dose of ${name} should I take now: ${yours} or ${theirs}?`, "Can my records be updated so they match what I take?"],
        sources: [yourList(mine.text), record.last],
      }, ["med-dose", key, regimen(mine), theirs]);
      return "differs";
    }
    if (record.status === "not-in-latest") {
      add({
        category: "medications", priority: highRisk ? "high" : "medium",
        title: `${name} is on your list but not in your most recent record`,
        explanation: `You entered ${mine.text} on Home. ${recordSide(record)} lists it, but your most recent record does not. This does not mean it was stopped.`,
        whyItMatters: "If your newest care team does not know you take a medicine, your supply could run out or it could interact with something new.",
        questions: [`Should I still be taking ${name}?`, `Does my current care team know I take ${name}?`],
        sources: [yourList(mine.text), record.last],
      }, ["med-not-in-latest", key]);
      return "differs";
    }
    return "matches";
  });

  const enteredMedicationKeys = new Set(entered.medications.map((medication) => medicationKey(readEntered(medication).name)));
  const comparesMissingMedications = entered.medicationsStatus === "none" || (entered.medications.length > 0 && entered.medicationsStatus !== "unknown");
  if (comparesMissingMedications) {
    for (const record of profile.medications) {
      if (record.status !== "in-latest" || enteredMedicationKeys.has(record.key)) continue;
      const highRisk = medicationClasses(record.label).some((medicationClass) => highRiskClasses.has(medicationClass));
      const dose = record.detail && record.detail !== "no dose listed" ? ` ${record.detail}` : "";
      add({
        category: "medications", priority: highRisk ? "high" : "medium",
        title: entered.medicationsStatus === "none" ? `${record.label} is in your records, but your list says no medications`
          : `${record.label} is in your records but not on your list`,
        explanation: `${recordSide(record)} lists ${record.label}${dose}. It is not on the medication list you entered on Home.`,
        whyItMatters: highRisk
          ? "A gap in this kind of medicine can be dangerous. For buprenorphine or methadone, missed doses raise the risk of withdrawal and overdose."
          : "If a medicine in your records is not one you take, or you forgot it, your care team needs to know.",
        questions: [`Am I supposed to be taking ${record.label}${dose}?`, "Can my medication list be updated so it matches?"],
        sources: [record.last],
      }, ["med-not-on-list", record.key, entered.medicationsStatus ?? "list"]);
    }
  }

  // ---- Conditions ----
  const conditionMatches = entered.conditions.map((condition): EnteredMatch => {
    const key = conditionKey(condition);
    const label = findConditionConcept(condition)?.label ?? condition.trim();
    const record = profile.conditions.find((entry) => entry.key === key);
    if (record) return "matches";
    add({
      category: "diagnoses", priority: "routine",
      title: `${label} is on your list but not in your records`,
      explanation: `You entered ${condition.trim()} on Home. None of your uploaded records lists it.`,
      whyItMatters: "A care team that does not know about a condition may plan care without it.",
      questions: [`Can ${label} be added to my records?`],
      sources: [yourList(condition.trim())],
    }, ["condition-not-in-records", key]);
    return "not-in-records";
  });

  const enteredConditionKeys = new Set(entered.conditions.map(conditionKey));
  const comparesMissingConditions = entered.conditionsStatus === "none" || (entered.conditions.length > 0 && entered.conditionsStatus !== "unknown");
  if (comparesMissingConditions) {
    for (const record of profile.conditions) {
      if (record.status !== "in-latest" || enteredConditionKeys.has(record.key)) continue;
      add({
        category: "diagnoses", priority: highRiskConditions.has(record.key) ? "high" : "medium",
        title: entered.conditionsStatus === "none" ? `${record.label} is in your records, but your list says no conditions`
          : `${record.label} is in your records but not on your list`,
        explanation: `${recordSide(record)} lists ${record.label}. It is not on the list of conditions you entered on Home.`,
        whyItMatters: "If a diagnosis in your records is wrong, or still needs care, your care team should know.",
        questions: [`Is ${record.label} still one of my diagnoses?`, `Who is managing my ${record.label.toLowerCase()}?`],
        sources: [record.last],
      }, ["condition-not-on-list", record.key, entered.conditionsStatus ?? "list"]);
    }
  }

  // ---- Allergies ----
  const allergyMatches = entered.allergies.map(({ allergen, reaction }): EnteredMatch => {
    const text = reaction ? `${allergen} (${reaction})` : allergen;
    const name = capitalize(allergenKey(allergen));
    if (profile.allergies.some((entry) => sameAllergen(entry.label, allergen))) return "matches";
    const nka = !profile.allergies.length ? profile.noKnownAllergies : undefined;
    add({
      category: "allergies", priority: nka ? "high" : "medium",
      title: nka ? `${name} allergy on your list conflicts with "No Known Allergies" in your records`
        : `${name} allergy is on your list but not in your records`,
      explanation: nka
        ? `You entered ${text} on Home. ${nka.documentName} (${formatRecordDate(nka.date)}) records no known allergies.`
        : `You entered ${text} on Home. None of your uploaded records lists it.`,
      whyItMatters: "If an allergy is missing from a record, a care team could prescribe a medicine that causes a reaction.",
      questions: [`Can you add my ${name.toLowerCase()} allergy to my chart?`, `Which medicines should I avoid because of my ${name.toLowerCase()} allergy?`],
      sources: nka ? [yourList(text), nka] : [yourList(text)],
    }, ["allergy-not-in-records", allergenKey(allergen)]);
    return nka ? "differs" : "not-in-records";
  });

  const comparesMissingAllergies = entered.allergiesStatus === "none" || (entered.allergies.length > 0 && entered.allergiesStatus !== "unknown");
  if (comparesMissingAllergies) {
    for (const record of profile.allergies) {
      if (entered.allergies.some(({ allergen }) => sameAllergen(record.label, allergen))) continue;
      add({
        category: "allergies", priority: "high",
        title: entered.allergiesStatus === "none" ? `${record.label} allergy is in your records, but your list says no allergies`
          : `${record.label} allergy is in your records but not on your list`,
        explanation: `${recordSide(record)} documents ${record.label}. It is not on the allergy list you entered on Home.`,
        whyItMatters: "If you do have this allergy, every care team needs to know. If you do not, the record should be corrected.",
        questions: [`Do I have a ${allergenKey(record.label)} allergy?`, "Can my records and my list be updated so they match?"],
        sources: [record.last],
      }, ["allergy-not-on-list", record.key, entered.allergiesStatus ?? "list"]);
    }
  }

  return { discrepancies, medications: medicationMatches, conditions: conditionMatches, allergies: allergyMatches };
}

const priorityRank = { high: 0, medium: 1, routine: 2 };

/** The analysis with the "Your list vs. your records" differences added, still ordered by priority. */
export function withYourList(analysis: RecordAnalysis, entered: EnteredHealthInformation): RecordAnalysis {
  const { discrepancies } = checkYourList(analysis, entered);
  if (!discrepancies.length) return analysis;
  return {
    ...analysis,
    discrepancies: [...analysis.discrepancies, ...discrepancies].sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]),
  };
}
