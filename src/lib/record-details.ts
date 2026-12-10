// Reads record details that sit outside the core comparison categories:
// immunizations, surgical history, providers, appointments, and treatment plans.
// Each detail keeps its source line and page so it can be traced to the original document.

export type RecordDetailCategory = "immunizations" | "surgical-history" | "providers" | "appointments" | "treatment-plan";

export type RecordDetail = {
  category: RecordDetailCategory;
  text: string;
  documentId: string;
  pageNumber?: number;
  sourceText: string;
};

export const recordDetailLabels: Record<RecordDetailCategory, string> = {
  immunizations: "Immunizations",
  "surgical-history": "Surgical history",
  providers: "Providers",
  appointments: "Appointments",
  "treatment-plan": "Treatment plan",
};

const sectionHeadings: readonly [RegExp, RecordDetailCategory][] = [
  [/^(?:immunizations?|vaccines?|vaccinations?|immunization history)$/i, "immunizations"],
  [/^(?:past )?surgical history$|^(?:past )?surger(?:y|ies)$|^procedures?$|^psh$/i, "surgical-history"],
  [/^(?:treatment )?plan$|^assessment and plan$|^a\/p$|^plan of care$/i, "treatment-plan"],
  [/^(?:upcoming |scheduled )?appointments?$/i, "appointments"],
  [/^(?:care team|providers?)$/i, "providers"],
];

const inlineFields: readonly [RegExp, RecordDetailCategory][] = [
  [/^(?:provider|primary care provider|pcp|attending(?: physician)?|clinician|physician|prescriber|seen by|doctor)$/i, "providers"],
  [/^(?:next appointment|appointment|scheduled appointment|return visit|next visit)$/i, "appointments"],
  [/^(?:immunizations?|vaccines?)$/i, "immunizations"],
  [/^(?:plan|treatment plan)$/i, "treatment-plan"],
];

const listMarker = /^\s*(?:[-*•–—]|\d+[.)])\s+/u;
const emptyValue = /^(?:none|n\/a|not documented|not applicable|unknown)\.?$/i;

export function extractRecordDetails(documentId: string, sections: readonly { text: string; pageNumber?: number }[]): RecordDetail[] {
  const details: RecordDetail[] = [];
  for (const { text, pageNumber } of sections) {
    let current: RecordDetailCategory | undefined;
    for (const rawLine of text.split(/\r\n|\n|\r/)) {
      const line = rawLine.trim();
      if (!line) {
        current = undefined;
        continue;
      }
      const marker = listMarker.exec(rawLine);
      if (!marker) {
        const separator = line.indexOf(":");
        const label = (separator === -1 ? line : line.slice(0, separator)).trim().replace(/^#+\s*|\*+/g, "");
        const value = separator === -1 ? "" : line.slice(separator + 1).trim();
        const heading = sectionHeadings.find(([pattern]) => pattern.test(label))?.[1];
        const inline = inlineFields.find(([pattern]) => pattern.test(label))?.[1];
        if (heading || inline) {
          current = heading;
          const category = heading ?? inline!;
          if (value && !emptyValue.test(value)) details.push({ category, text: value, documentId, pageNumber, sourceText: line });
          continue;
        }
        // Any other label or heading ends the current section.
        if (separator !== -1 || /^[A-Z][A-Za-z /&-]{2,40}$/.test(line)) {
          current = undefined;
          continue;
        }
      }
      if (!current) continue;
      const value = line.replace(listMarker, "").trim();
      if (value && !emptyValue.test(value)) details.push({ category: current, text: value, documentId, pageNumber, sourceText: line });
    }
  }
  return details;
}
