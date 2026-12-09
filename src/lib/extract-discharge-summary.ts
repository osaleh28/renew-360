import type { ExtractedMedicalItem } from "./extract-medical-information.ts";

type Context = Pick<ExtractedMedicalItem, "documentId" | "sectionIndex" | "pageNumber" | "method">;
type Category = ExtractedMedicalItem["category"];
type Row = { text: string; start: number; end: number };
type Span = { start: number; end: number };

const bullet = /^\s*(?:[-*•\uF0B7]|\d+[.)])\s+/u;
const noEntry = /^(?:none(?: documented| reported)?|n\/a|not applicable|not documented|nil)\.?$/i;
const template = /^(?:(?:include|list|enter|document|insert|describe|specify)\s|(?:example|template|editorial guidance)\b)/i;
const uncertain = /\b(?:likely|possible|possibly|probable|suspect(?:ed)?|rule out|cannot exclude|uncertain|unconfirmed|questionable)\b|\?/i;
const denied = /^(?:no\b|denies\b|without\b|negative\b)/i;
const negatedCondition = /\b(?:ruled out|was denied|not present|negative for)\b/i;
const sentenceSegmenter = new Intl.Segmenter("en", { granularity: "sentence" });

function rowsOf(text: string): Row[] {
  return Array.from(text.matchAll(/[^\r\n]+/g), (match) => ({ text: match[0], start: match.index, end: match.index + match[0].length }));
}

function isDischargePage(rows: readonly Row[]): boolean {
  const headings = rows.map(({ text }) => text.trim()).join("\n");
  return (/^Discharge Diagnosis:/im.test(headings) && /^Conditions Impacting Hospital LOS:/im.test(headings)) ||
    (/^Medications at Discharge:/im.test(headings) && /^Unchanged Medications:/im.test(headings)) ||
    (/^Follow-Up Instructions for Patient:/im.test(headings) && /^Follow-Up Plan Recommended for Receiving Providers:/im.test(headings));
}

function sentenceSpans(source: string, { start, end }: Span): Span[] {
  const flattened = source.slice(start, end).replace(/[\r\n]/g, " ");
  return Array.from(sentenceSegmenter.segment(flattened), ({ index, segment }) => ({
    start: start + index + segment.length - segment.trimStart().length,
    end: start + index + segment.trimEnd().length,
  }));
}

function normalizedText(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

export function extractDischargeSummaryPage(source: string, context: Context): ExtractedMedicalItem[] | undefined {
  const rows = rowsOf(source);
  if (!isDischargePage(rows)) return;

  const items: ExtractedMedicalItem[] = [];
  function emit(category: Category, span: Span, text = normalizedText(source.slice(span.start, span.end)),
    details: Pick<ExtractedMedicalItem, "medicationStatus" | "conditionStatus" | "sourceSentence"> = {}) {
    if (!text || noEntry.test(text) || template.test(text)) return;
    const reviewReasons = [];
    if (context.method === "OCR") reviewReasons.push("OCR text needs verification against the original.");
    if (category === "conditions" && uncertain.test(text)) reviewReasons.push("The source describes this diagnosis as uncertain.");
    items.push({ ...context, ...details, category, text, sourceStart: span.start, sourceEnd: span.end,
      sourceText: source.slice(span.start, span.end), requiresHumanVerification: true, reviewReasons });
  }

  let category: Category | undefined;
  let conditionStatus: ExtractedMedicalItem["conditionStatus"];
  let medicationStatus: ExtractedMedicalItem["medicationStatus"];
  let followUp: "patient" | "provider" | "referral" | undefined;
  let block: Span | undefined;

  function flush() {
    if (!block || !category) return;
    const active = block;
    block = undefined;
    const quoted = source.slice(active.start, active.end);
    if (category === "conditions") {
      for (const part of quoted.matchAll(/[^,;]+/g)) {
        const value = normalizedText(part[0]);
        if (denied.test(value) || negatedCondition.test(value)) break;
        if (template.test(value)) continue;
        const start = active.start + part.index + part[0].length - part[0].trimStart().length;
        const end = active.start + part.index + part[0].trimEnd().length;
        // Keep contextual qualifiers in evidence even when the name can be separated from them.
        const name = value.replace(/\s+with no known\b.*$/i, "");
        emit(category, { start, end }, name, { conditionStatus, sourceSentence: quoted });
      }
    } else if (followUp === "provider") {
      const statements = sentenceSpans(source, active);
      for (const [index, sentence] of statements.entries()) {
        const value = normalizedText(source.slice(sentence.start, sentence.end));
        if (!/\bfollow[ -]up\b/i.test(value) || !/\b(?:in|within)\s+(?:\d+|one|two|three|four)\s+(?:days?|weeks?)\b/i.test(value)) continue;
        const next = statements[index + 1];
        const combined = next && /^please repeat\b/i.test(source.slice(next.start, next.end))
          ? { start: sentence.start, end: next.end } : sentence;
        emit(category, combined);
      }
    } else {
      emit(category, active, undefined, category === "medications" ? { medicationStatus } : {});
    }
  }

  for (const row of rows) {
    const line = row.text.trim();
    const discharge = /^discharge diagnosis:\s*(\S.*)$/i.exec(line);
    const medicationHeading = /^(unchanged|new|adjusted|discontinued) medications:\s*$/i.exec(line);
    const conditionHeading = /^(diagnosis\s*\(co[- ]morbidities and risks\)|conditions (?:not )?impacting (?:hospital )?los:|pre[- ]existing:|developed:)$/i.exec(line);
    const nextFollowUp = /^follow[- ]up instructions for patient:$/i.test(line) ? "patient"
      : /^follow[- ]up plan recommended for receiving providers:$/i.test(line) ? "provider"
      : /^referrals and appointments:$/i.test(line) ? "referral" : undefined;
    if (discharge || medicationHeading || conditionHeading || nextFollowUp ||
        /^(?:allergies:|discharge plan|medications at discharge:|risks:.*|reason for hospitalization|why.+hospital|.*(?:summary|sent|copies) (?:to|forwarded to):|important contacts:)$/i.test(line)) {
      flush();
      category = undefined;
      followUp = nextFollowUp;
      medicationStatus = undefined;
      conditionStatus = undefined;
      if (discharge) {
        const end = row.start + row.text.trimEnd().length;
        emit("conditions", { start: end - discharge[1].length, end }, discharge[1],
          { conditionStatus: "discharge diagnosis", sourceSentence: line });
      } else if (conditionHeading) {
        category = "conditions";
        if (/^pre[- ]existing/i.test(line)) conditionStatus = "pre-existing";
        if (/^developed/i.test(line)) conditionStatus = "developed during hospitalization";
      } else if (medicationHeading && !/^discontinued/i.test(line)) {
        category = "medications";
        medicationStatus = medicationHeading[1].toLowerCase() as ExtractedMedicalItem["medicationStatus"];
      } else if (/^medications at discharge:$/i.test(line)) {
        category = "medications";
      } else if (nextFollowUp) {
        category = "follow-up";
      } else if (/^allergies:$/i.test(line)) {
        category = "allergies";
      }
      continue;
    }

    if (!category) continue;
    if (template.test(line)) {
      flush();
      continue;
    }
    const marker = row.text.match(bullet)?.[0];
    if (followUp === "referral") {
      if (!block && !/^(?:(?:a|an|the) )?(?:new )?referral\b/i.test(line)) continue;
      // The next left-aligned label after the comments column closes the referral table.
      if (block && /^[\p{L}][\p{L} /-]{2,55}:$/u.test(line)) {
        flush();
        category = undefined;
        continue;
      }
    } else if (!followUp && /^[a-z][a-z /-]{2,55}:$/i.test(line)) {
      flush();
      category = undefined;
      continue;
    }
    if (marker) flush();
    if (!block && !marker && !followUp) continue;
    const start = row.start + (marker?.length ?? row.text.length - row.text.trimStart().length);
    block = { start: block?.start ?? start, end: row.start + row.text.trimEnd().length };
  }
  flush();

  // The hospital-course continuation can contain an explicitly qualified diagnosis without its own heading.
  const courseEnd = rows.findIndex(({ text }) => /^(?:tests|investigations|allergies|discharge plan|medications at discharge):?$/i.test(text.trim()));
  if (courseEnd >= 0 && rows.some(({ text }) => /^medications at discharge:/i.test(text.trim()))) {
    for (const span of sentenceSpans(source, { start: 0, end: rows[courseEnd].start })) {
      const sentence = normalizedText(source.slice(span.start, span.end));
      const likely = /\b([A-Z][A-Z0-9]{1,8}) was the likely underlying\b/.exec(sentence);
      if (likely && !/\b(?:not|never|ruled out)\b/i.test(sentence)) emit("conditions", span, `Likely ${likely[1]}`);
    }
  }
  return items.sort((first, second) => first.sourceStart - second.sourceStart);
}
