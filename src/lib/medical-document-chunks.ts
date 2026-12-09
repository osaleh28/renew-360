import type { MedicalExtractionDocument } from "./ai-medical-extraction.ts";

type Section = MedicalExtractionDocument["sections"][number];

export const maxExtractionChunkBytes = 6 * 1024;
export const maxExtractionChunks = 12;

const encoder = new TextEncoder();
const sentenceSegmenter = new Intl.Segmenter("en", { granularity: "sentence" });

function jsonBytes(value: unknown): number {
  return encoder.encode(JSON.stringify(value)).byteLength;
}

function splitSection(documentId: string, section: Section): Section[] {
  const { text, pageNumber } = section;
  const availableBytes = maxExtractionChunkBytes - jsonBytes({ documentId, sections: [{ pageNumber, text: "" }] });
  // The empty JSON string's two quotes are already included in the envelope budget.
  const fits = (fragment: string) => jsonBytes(fragment) - 2 <= availableBytes;
  if (fits(text)) return [section];

  // PDF wrapping need not mark a sentence break. This replacement preserves character offsets.
  const boundaries = Array.from(sentenceSegmenter.segment(text.replace(/[\r\n]/g, " ")),
    ({ index, segment }) => index + segment.length);
  const fragments: Section[] = [];
  let start = 0;
  let boundaryIndex = 0;
  while (start < text.length) {
    let low = start;
    let high = text.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (fits(text.slice(start, middle))) low = middle;
      else high = middle - 1;
    }
    // Keep a Unicode surrogate pair together even when a single sentence must be split.
    let end = low;
    if (/[\uD800-\uDBFF]/.test(text.charAt(end - 1)) && /[\uDC00-\uDFFF]/.test(text.charAt(end))) end--;
    if (end <= start) throw new Error("The document cannot fit the extraction chunk budget.");
    if (end < text.length) {
      while (boundaryIndex < boundaries.length && boundaries[boundaryIndex] <= end) boundaryIndex++;
      const sentenceEnd = boundaries[boundaryIndex - 1];
      if (sentenceEnd > start) {
        end = sentenceEnd;
      } else {
        const fragment = text.slice(start, end);
        const boundary = fragment.search(/\s+\S*$/u);
        // On an oversized sentence, prefer a nearby word boundary to a split inside a word.
        if (boundary > fragment.length / 2) end = start + boundary + 1;
      }
    }
    fragments.push({ pageNumber, text: text.slice(start, end) });
    start = end;
  }
  return fragments;
}

/** Pack exact source slices without renumbering pages or dropping text. */
export function chunkMedicalDocument({ documentId, sections }: MedicalExtractionDocument): MedicalExtractionDocument[] {
  const chunks: MedicalExtractionDocument[] = [];
  let pending: Section[] = [];
  for (const section of sections) {
    for (const fragment of splitSection(documentId, section)) {
      const combined = { documentId, sections: [...pending, fragment] };
      if (pending.length && (pending.at(-1)?.pageNumber === fragment.pageNumber || jsonBytes(combined) > maxExtractionChunkBytes)) {
        chunks.push({ documentId, sections: pending });
        pending = [];
      }
      pending.push(fragment);
    }
  }
  if (pending.length) chunks.push({ documentId, sections: pending });
  if (chunks.length > maxExtractionChunks) throw new Error("The document exceeds the extraction request budget.");
  return chunks;
}
