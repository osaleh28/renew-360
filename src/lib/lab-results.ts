// Reads common laboratory results and blood pressure readings from document text.
// A result is marked out of range only when the record flags it, or when the value falls outside a
// typical adult reference range listed below. Ranges vary by laboratory; findings are for review only.

export type LabId = "hba1c" | "creatinine" | "egfr" | "potassium" | "glucose" | "ldl" | "inr" | "tsh" | "hemoglobin" | "viral-load" | "blood-pressure";

export type LabResult = {
  lab: LabId;
  label: string;
  value: string;
  status: "high" | "low" | "flagged" | "in-range" | "no-range";
  basis?: "flagged in the record" | "outside the typical range";
  typicalRange?: string;
  documentId: string;
  pageNumber?: number;
  sourceText: string;
};

type LabDefinition = {
  lab: LabId;
  label: string;
  name: RegExp;
  unit?: RegExp;
  low?: number;
  high?: number;
  typicalRange?: string;
};

const number = String.raw`(\d+(?:\.\d+)?)`;

const definitions: readonly LabDefinition[] = [
  { lab: "hba1c", label: "Hemoglobin A1c", name: /\b(?:hb\s?a1c|hgb\s?a1c|hemoglobin a1c|a1c|glycated hemoglobin)\b/i, unit: /%/, high: 6.4, typicalRange: "below 5.7%" },
  { lab: "creatinine", label: "Creatinine", name: /\b(?:serum )?creatinine\b|\bcr\b/i, low: 0.59, high: 1.35, typicalRange: "about 0.6–1.3 mg/dL" },
  { lab: "egfr", label: "eGFR (kidney function)", name: /\begfr\b/i, low: 60, typicalRange: "60 or higher" },
  { lab: "potassium", label: "Potassium", name: /\bpotassium\b|\bk\+?(?=\s*[:=])/i, low: 3.5, high: 5.1, typicalRange: "about 3.5–5.0 mmol/L" },
  { lab: "glucose", label: "Glucose", name: /\b(?:fasting |random |blood )?glucose\b/i, low: 70, high: 180, typicalRange: "about 70–180 mg/dL" },
  { lab: "ldl", label: "LDL cholesterol", name: /\bldl(?:[- ]c)?\b(?: cholesterol)?/i, high: 159, typicalRange: "below 160 mg/dL" },
  { lab: "inr", label: "INR", name: /\binr\b/i },
  { lab: "tsh", label: "TSH (thyroid)", name: /\btsh\b/i, low: 0.4, high: 4.5, typicalRange: "about 0.4–4.5 mIU/L" },
  { lab: "hemoglobin", label: "Hemoglobin", name: /\b(?:hemoglobin|hgb|hb)\b(?!\s*a1c)/i, low: 12, high: 17.5, typicalRange: "about 12–17.5 g/dL" },
  { lab: "viral-load", label: "HIV viral load", name: /\b(?:hiv )?viral load\b/i, high: 199, typicalRange: "below 200 copies/mL" },
];

// Goals, orders, and plans mention lab names without reporting a result.
const notAResult = /\b(?:goal|target|recheck|repeat|order(?:ed)?|due|check|schedule[d]?|pending|draw|monitor)\b|[<>≤≥]/i;
const explicitHigh = /\((?:h|hi|high|critical high)\)|\s(?:h|high)\s*$|\b(?:high|elevated|abnormal|critical)\b/i;
const explicitLow = /\((?:l|lo|low|critical low)\)|\s(?:l|low)\s*$|\blow\b/i;

function classify(definition: LabDefinition, value: number, line: string): Pick<LabResult, "status" | "basis"> {
  const tail = line.slice(line.search(/\d/));
  if (explicitHigh.test(tail)) return { status: definition.low !== undefined && definition.high === undefined ? "flagged" : "high", basis: "flagged in the record" };
  if (explicitLow.test(tail)) return { status: "low", basis: "flagged in the record" };
  if (definition.high !== undefined && value > definition.high) return { status: "high", basis: "outside the typical range" };
  if (definition.low !== undefined && value < definition.low) return { status: "low", basis: "outside the typical range" };
  return { status: definition.low === undefined && definition.high === undefined ? "no-range" : "in-range" };
}

const bloodPressure = /\b(?:bp|blood pressure)\b[^0-9\n]{0,12}(\d{2,3})\s*\/\s*(\d{2,3})/i;

export function extractLabResults(documentId: string, sections: readonly { text: string; pageNumber?: number }[]): LabResult[] {
  const results: LabResult[] = [];
  for (const { text, pageNumber } of sections) {
    for (const rawLine of text.split(/\r\n|\n|\r/)) {
      const line = rawLine.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim();
      if (!line) continue;

      const pressure = bloodPressure.exec(line);
      if (pressure && !/\b(?:goal|target)\b|[<>≤≥]/i.test(line)) {
        const systolic = Number(pressure[1]);
        const diastolic = Number(pressure[2]);
        const status = systolic >= 140 || diastolic >= 90 ? "high" : systolic < 90 || diastolic < 60 ? "low" : "in-range";
        results.push({
          lab: "blood-pressure", label: "Blood pressure", value: `${systolic}/${diastolic} mmHg`, status,
          basis: status === "in-range" ? undefined : "outside the typical range", typicalRange: "below 140/90 mmHg",
          documentId, pageNumber, sourceText: rawLine.trim(),
        });
        continue;
      }

      for (const definition of definitions) {
        const name = definition.name.exec(line);
        if (!name) continue;
        const afterName = line.slice(name.index + name[0].length);
        const before = afterName.search(/\d/);
        if (before < 0 || before > 16 || notAResult.test(afterName.slice(0, before)) || notAResult.test(line.slice(0, name.index))) continue;
        const match = new RegExp("^" + number).exec(afterName.slice(before));
        if (!match) continue;
        const remainder = afterName.slice(before + match[0].length);
        if (definition.unit && !definition.unit.test(remainder.slice(0, 4))) continue;
        const value = Number(match[1]);
        const unit = /^\s*(%|mg\/dl|mmol\/l|meq\/l|ml\/min(?:\/1\.73\s?m2)?|g\/dl|miu\/l|copies\/ml)/i.exec(remainder)?.[1] ?? "";
        results.push({
          lab: definition.lab, label: definition.label, value: (match[1] + (unit ? (unit === "%" ? "%" : " " + unit) : "")).trim(),
          ...classify(definition, value, line), typicalRange: definition.typicalRange,
          documentId, pageNumber, sourceText: rawLine.trim(),
        });
        break;
      }
    }
  }
  return results;
}

export function isOutOfRange(result: LabResult) {
  return result.status === "high" || result.status === "low" || result.status === "flagged";
}
