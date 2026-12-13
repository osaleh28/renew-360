// Ask RENEW answers questions only from the patient's own records, plus a built-in plain-language
// dictionary of medical terms. It does not use an AI model, so it cannot invent information.
// Every answer cites its sources and says what it could not find.

import { findConditionConcept, findMedicationConcept } from "./clinical-concepts.ts";
import { formatRecordDate, type RecordAnalysis, type RecordSource } from "./record-analysis.ts";
import { recordDetailLabels, type RecordDetailCategory } from "./record-details.ts";
import { explainMedicalTerm, explainWordEnding, findTermQuestion, isDefinitionQuestion, medicalTermForms, medicalTerms, type TermMatch } from "./medical-terms.ts";

export type AskAnswer = {
  lines: string[];
  sources: RecordSource[];
  uncertainty: string;
  links: { label: string; href: string }[];
};

export const suggestedQuestions = [
  "What does \"HTN\" mean?",
  "What is hypertension?",
  "What medications am I taking?",
  "What is my lisinopril dose?",
  "Do I have any allergies?",
  "What changed in my records?",
  "What are my latest lab results?",
  "When is my next appointment?",
  "What should I ask my doctor?",
  "What might be missing from my records?",
];

const standardUncertainty = "This answer comes only from the documents you uploaded. They may be incomplete or out of date. Confirm with your care team.";

function words(question: string) {
  return question.toLowerCase().replace(/[^a-z0-9\s/-]/g, " ");
}

function cite(source: RecordSource) {
  return `${source.documentName}, ${formatRecordDate(source.date)}`;
}

function answer(lines: string[], sources: RecordSource[] = [], links: AskAnswer["links"] = [], uncertainty = standardUncertainty): AskAnswer {
  const unique = [...new Map(sources.map((source) => [JSON.stringify(source), source])).values()];
  return { lines, sources: unique.slice(0, 6), uncertainty, links };
}

/** Lines in the patient's records that use a dictionary term, for "This appears in your records". */
function findTermInRecords({ entry, viaAbbreviation, viaAlias, viaBrand }: TermMatch, analysis: RecordAnalysis | undefined): RecordSource[] {
  if (!analysis) return [];
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  // Short abbreviations match only in capitals, so "IM" does not match the word "im". A longer term that starts with this one
  // ("Hemoglobin A1c" for "hemoglobin") is a different thing, so those lines do not count.
  const allForms = medicalTerms.flatMap(medicalTermForms);
  const patterns = medicalTermForms(entry).map((form) => {
    const longer = allForms.filter((other) => other.toLowerCase().startsWith(`${form.toLowerCase()} `)).map((other) => escape(other.slice(form.length)));
    const notLonger = longer.length ? `(?!${longer.join("|")})` : "";
    // A word joined to another ("naloxone" in "buprenorphine-naloxone") is part of a different name.
    return new RegExp(`(?<![A-Za-z0-9/-])${escape(form)}(?![A-Za-z0-9]|[-/][A-Za-z])${notLonger}`, form.length <= 3 ? "" : "i");
  });
  const matches: RecordSource[] = [];
  for (const record of analysis.records) {
    for (const section of record.sections) {
      for (const line of section.text.split(/\r\n|\n|\r/)) {
        if (patterns.some((pattern) => pattern.test(line))) {
          matches.push({ documentId: record.id, documentName: record.title, date: record.date, pageNumber: section.pageNumber, sourceText: line.trim() });
        }
      }
    }
  }
  // Lines that use the exact word the person asked about come first.
  const asked = viaAbbreviation ?? viaAlias ?? viaBrand;
  const usesAsked = (line: string) => Boolean(asked && line.toLowerCase().includes(asked.toLowerCase()));
  return [...matches.filter(({ sourceText }) => usesAsked(sourceText)), ...matches.filter(({ sourceText }) => !usesAsked(sourceText))];
}

function explainTerm(found: TermMatch, analysis: RecordAnalysis | undefined): AskAnswer {
  const lines = explainMedicalTerm(found);
  const inRecords = findTermInRecords(found, analysis);
  const [first] = inRecords;
  if (first) {
    lines.push(inRecords.length === 1
      ? `It appears in your records: "${first.sourceText}" (${cite(first)}).`
      : `It appears in your records ${inRecords.length} times, for example: "${first.sourceText}" (${cite(first)}).`);
  }
  return answer(lines, inRecords, [],
    "This is a general definition from RENEW's medical dictionary, not advice about your own health. Ask your care team what it means for you.");
}

export function askRenew(question: string, analysis: RecordAnalysis | undefined): AskAnswer {
  // "What does HTN mean?" and "What is hypertension?" are answered from the dictionary, even before any records are added.
  const term = findTermQuestion(question);
  if (term) return explainTerm(term, analysis);
  const ending = explainWordEnding(question);
  if (ending) return answer(ending, [], [], "This explains how the word is built, not what it means for you. Ask your care team.");

  const text = words(question);
  if (!analysis) {
    return answer(["You have no records in RENEW yet. Upload documents in My Documents and ask again."], [],
      [{ label: "Go to My Documents", href: "/handoff-intelligence" }], "RENEW answers only from records you add.");
  }
  const { profile, discrepancies, labTrends } = analysis;
  const openDiscrepancy = (match: (title: string) => boolean) => discrepancies.filter(({ title }) => match(title));

  // A specific medication by name, generic name, or brand name.
  const medication = profile.medications.find((entry) => {
    const names = [entry.label.toLowerCase(), entry.key, ...(findMedicationConcept(entry.key)?.brands ?? [])];
    return names.some((name) => name && new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text));
  });
  if (medication) {
    const related = openDiscrepancy((title) => title.toLowerCase().includes(medication.label.toLowerCase()));
    const lines = [
      medication.status === "in-latest"
        ? `${medication.label} is listed as ${medication.detail} in your most recent medication list (${cite(medication.last)}).`
        : `${medication.label} ${medication.detail} was last listed in ${cite(medication.last)}. It is not in your most recent medication list. That does not mean it was stopped.`,
      ...related.map((discrepancy) => `Note: ${discrepancy.title}. ${discrepancy.explanation}`),
    ];
    return answer(lines, [medication.last, ...related.flatMap(({ sources }) => sources)],
      related.length ? [{ label: "Review in My Discrepancies", href: "/discrepancies" }] : [],
      related.length ? "Your records disagree about this medication. Only your prescriber or pharmacist can tell you which is correct." : standardUncertainty);
  }

  if (/\b(?:allerg\w*|reactions?|nkda|nka)\b/.test(text)) {
    const conflicts = discrepancies.filter(({ category }) => category === "allergies");
    const lines = profile.allergies.length
      ? profile.allergies.map((allergy) => `${allergy.label} — documented in ${cite(allergy.last)}.`)
      : [profile.noKnownAllergies ? `Your records say "No Known Allergies" (${cite(profile.noKnownAllergies)}).` : "I did not find any allergy information in your records."];
    lines.push(...conflicts.map((conflict) => `Conflict: ${conflict.explanation}`));
    return answer(lines, [...profile.allergies.map(({ last }) => last), ...(profile.noKnownAllergies ? [profile.noKnownAllergies] : [])],
      conflicts.length ? [{ label: "Review in My Discrepancies", href: "/discrepancies" }] : [],
      conflicts.length ? "Your records disagree about allergies. Tell every new provider and pharmacist about any allergy you know you have." : standardUncertainty);
  }

  if (/\b(?:medication|medications|medicine|medicines|meds|pills|prescriptions?|taking)\b/.test(text)) {
    const current = profile.medications.filter(({ status }) => status === "in-latest");
    const earlier = profile.medications.filter(({ status }) => status === "not-in-latest");
    const lines = current.length
      ? [`Your most recent medication list has ${current.length}:`, ...current.map(({ label, detail }) => `• ${label} ${detail ?? ""}`.trimEnd())]
      : ["I did not find a medication list in your records."];
    if (earlier.length) lines.push(`Listed earlier but not in your most recent list: ${earlier.map(({ label }) => label).join(", ")}. Ask whether you should still take ${earlier.length === 1 ? "it" : "them"}.`);
    return answer(lines, profile.medications.map(({ last }) => last), [{ label: "See My Health", href: "/my-health" }]);
  }

  const condition = profile.conditions.find((entry) => text.includes(entry.label.toLowerCase()) ||
    findConditionConcept(text.replace(/^.*?\b(?:have|about|my)\s+/, "").trim())?.label === entry.label);
  if (condition || /\b(?:condition|conditions|diagnos\w*|problems?|illness)\b/.test(text)) {
    const list = condition ? [condition] : profile.conditions;
    if (!list.length) return answer(["I did not find any diagnoses in your records."]);
    return answer(list.map((entry) => entry.status === "in-latest"
      ? `${entry.label} — in your most recent records (${cite(entry.last)}).`
      : `${entry.label} — documented in ${cite(entry.last)}, but not listed in your most recent record. That does not mean it has resolved.`),
    list.map(({ last }) => last), [{ label: "See My Health", href: "/my-health" }]);
  }

  const labNames: Record<string, { pattern: RegExp; label: string }> = {
    hba1c: { pattern: /\b(?:a1c|hba1c|sugar|glucose control)\b/, label: "hemoglobin A1c" },
    creatinine: { pattern: /\b(?:creatinine|kidney)\b/, label: "creatinine" },
    "blood-pressure": { pattern: /\b(?:blood pressure|bp)\b/, label: "blood pressure" },
    potassium: { pattern: /\bpotassium\b/, label: "potassium" },
    ldl: { pattern: /\b(?:ldl|cholesterol|lipids?|lipid panel)\b/, label: "cholesterol" },
    egfr: { pattern: /\begfr\b/, label: "eGFR" },
    glucose: { pattern: /\bglucose\b/, label: "glucose" },
    inr: { pattern: /\binr\b/, label: "INR" },
    tsh: { pattern: /\b(?:tsh|thyroid)\b/, label: "thyroid (TSH)" },
  };
  const lab = labTrends.find((trend) => labNames[trend.lab]?.pattern.test(text));
  const askedLab = Object.values(labNames).find(({ pattern }) => pattern.test(text));
  if (!lab && askedLab && /\b(?:my|latest|last|recent)\b/.test(text)) {
    return answer([`I did not find a ${askedLab.label} result in your records.`], [], [{ label: "Upload more records", href: "/handoff-intelligence" }],
      "Missing means not found in these documents. It may be in records you have not uploaded.");
  }
  if (lab || /\b(?:lab|labs|results?|tests?|blood work|vitals?)\b/.test(text)) {
    const list = lab ? [lab] : labTrends;
    if (!list.length) return answer(["I did not find lab results or vital signs in your records."], [], [{ label: "Upload more records", href: "/handoff-intelligence" }]);
    const lines = list.map((trend) => {
      const latest = trend.results.at(-1)!;
      const flag = latest.status === "high" || latest.status === "low" ? ` (${latest.status}${trend.typicalRange ? `; typical ${trend.typicalRange}` : ""})` : "";
      const history = trend.results.length > 1 ? ` Earlier: ${trend.results.slice(0, -1).map((result) => `${result.value} on ${formatRecordDate(result.date)}`).join(", ")}.` : "";
      return `${trend.label}: ${latest.value}${flag} on ${formatRecordDate(latest.date)}.${history}`;
    });
    return answer(lines, list.flatMap(({ results }) => results.slice(-2).map((result) => ({
      documentId: result.documentId, documentName: result.documentName, date: result.date, pageNumber: result.pageNumber, sourceText: result.sourceText,
    }))), [{ label: "See lab trends in My Health", href: "/my-health" }],
    "I can show your results, but I cannot tell you what they mean for your health. Ask your care team.");
  }

  if (/\b(?:appointment|appointments|follow-up|follow up|visit|next|schedule|see a doctor)\b/.test(text)) {
    const followUps = analysis.records.flatMap((record) => record.items.filter(({ category }) => category === "follow-up")
      .map((item) => ({ text: item.text, source: { documentId: record.id, documentName: record.title, date: record.date, pageNumber: item.pageNumber, sourceText: item.sourceText } })));
    const appointments = profile.details.filter(({ category }) => category === "appointments");
    const lines = [
      ...appointments.map((detail) => `Appointment: ${detail.text} (${detail.documentName}, ${formatRecordDate(detail.date)}).`),
      ...followUps.slice(-3).map(({ text: instruction, source }) => `Follow-up instruction: "${instruction}" (${cite(source)}).`),
    ];
    const conflict = discrepancies.find(({ category, type }) => category === "follow-up" && type === "conflicting");
    if (conflict) lines.push(`Your records disagree: ${conflict.explanation}`);
    if (!lines.length) lines.push("I did not find any appointments or follow-up instructions in your records.");
    if (!appointments.some(({ text: detail }) => /\d/.test(detail))) lines.push("I did not find a booked appointment with a date.");
    return answer(lines, followUps.map(({ source }) => source), [{ label: "Open Doctor Visit Prep", href: "/visit-prep" }]);
  }

  if (/\b(?:changed?|changes|different|differ|disagree|discrepanc\w*|conflict\w*|wrong|mistake)\b/.test(text)) {
    if (!discrepancies.length) return answer(["I did not find differences between your records."]);
    const top = discrepancies.slice(0, 5);
    return answer([`I found ${discrepancies.length} places where your records disagree or change. The most important:`,
      ...top.map(({ title, priority }) => `• ${title}${priority === "high" ? " (high priority)" : ""}`)],
    top.flatMap(({ sources }) => sources), [{ label: "Review all in My Discrepancies", href: "/discrepancies" }]);
  }

  if (/\b(?:ask|questions?|doctor|provider|prepare)\b/.test(text)) {
    const top = discrepancies.filter(({ priority }) => priority !== "routine").slice(0, 4);
    return answer(top.length ? ["Questions based on your records:", ...top.map(({ questions }) => `• ${questions[0]}`)]
      : ["Your records do not raise specific questions. You can still add your own in Doctor Visit Prep."],
    top.flatMap(({ sources }) => sources), [{ label: "Open Doctor Visit Prep", href: "/visit-prep" }]);
  }

  if (/\b(?:missing|gaps?|incomplete|need|needs)\b/.test(text)) {
    const items = analysis.careGaps.map(({ title }) => title);
    return answer(items.length ? ["Things I could not find in your records:", ...items.map((item) => `• ${item}`)] : ["I did not find obvious gaps in your records."],
      analysis.careGaps.flatMap(({ evidence }) => evidence.map((item) => {
        const record = analysis.records.find(({ id }) => id === item.documentId);
        return { ...item, documentName: record?.title ?? "Record", date: record?.date };
      })), [{ label: "Open What's Missing?", href: "/whats-missing" }],
      "Missing means not found in these documents. It may exist in records you have not uploaded.");
  }

  const detailCategory = (Object.keys(recordDetailLabels) as RecordDetailCategory[]).find((category) => ({
    immunizations: /\b(?:vaccine|vaccines|immuniz\w*|shots?)\b/, "surgical-history": /\b(?:surgery|surgeries|surgical|operations?|procedures?)\b/,
    providers: /\b(?:who is my|provider|doctors?|physician|clinic)\b/, appointments: /$^/, "treatment-plan": /\b(?:plan|treatment)\b/,
  })[category].test(text));
  if (detailCategory) {
    const details = profile.details.filter(({ category }) => category === detailCategory);
    return answer(details.length ? details.map((detail) => `${detail.text} (${detail.documentName}, ${formatRecordDate(detail.date)}).`)
      : [`I did not find ${recordDetailLabels[detailCategory].toLowerCase()} in your records.`],
    details.map((detail) => ({ documentId: detail.documentId, documentName: detail.documentName, date: detail.date, pageNumber: detail.pageNumber, sourceText: detail.sourceText })));
  }

  // Last resort: search the record text for the question's words.
  const terms = text.split(/\s+/).filter((term) => term.length > 3 && !/^(?:what|when|where|which|does|have|about|with|from|that|this|there|should|could|would|records?)$/.test(term));
  const matches: RecordSource[] = [];
  for (const record of analysis.records) {
    for (const section of record.sections) {
      for (const line of section.text.split(/\r\n|\n|\r/)) {
        if (terms.length && terms.some((term) => line.toLowerCase().includes(term))) {
          matches.push({ documentId: record.id, documentName: record.title, date: record.date, pageNumber: section.pageNumber, sourceText: line.trim() });
        }
      }
    }
  }
  if (matches.length) {
    return answer(["I could not answer that directly, but these lines in your records mention it:", ...matches.slice(0, 5).map((match) => `• "${match.sourceText}" (${cite(match)})`)],
      matches, [], "I matched words, not meaning. Read the original lines and ask your care team.");
  }
  if (isDefinitionQuestion(question)) {
    return answer(["That term is not in RENEW's medical dictionary yet, and I did not find it in your records. Ask your care team or pharmacist what it means."], [], [],
      "RENEW explains common medical terms and abbreviations. It does not guess at ones it does not know.");
  }
  return answer(["I could not find that in your records. Try one of the suggested questions, or ask your care team."], [], [],
    "RENEW only knows what is in the documents you uploaded.");
}
