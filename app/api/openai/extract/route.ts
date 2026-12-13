import { checkAiRequest } from "@/src/lib/ai-request-guard";
import { isOpenAiConfigured } from "@/src/lib/openai-config";
import { openAiNarrativeExtraction, type NarrativeExtractionDiagnostics } from "@/src/lib/openai-narrative-extraction";
import type { MedicalExtractionDocument } from "@/src/lib/ai-medical-extraction";

const headers = { "Cache-Control": "no-store" };
const maxRequestBytes = 32 * 1024;
const maxSections = 20;

function readDocument(input: unknown): MedicalExtractionDocument | undefined {
  if (!input || typeof input !== "object" || Object.keys(input).length !== 4 ||
      !("confirmed" in input) || input.confirmed !== true || !("synthetic" in input) || input.synthetic !== true ||
      !("documentId" in input) || typeof input.documentId !== "string" || !/^[\w-]{1,128}$/.test(input.documentId) ||
      !("sections" in input) || !Array.isArray(input.sections) || input.sections.length === 0 || input.sections.length > maxSections) return;

  const sections: { text: string; pageNumber?: number }[] = [];
  const pages = new Set<number>();
  for (const section of input.sections) {
    if (!section || typeof section !== "object" || Array.isArray(section) ||
        Object.keys(section).some((key) => key !== "text" && key !== "pageNumber") || typeof section.text !== "string") return;
    const pageNumber = section.pageNumber;
    if (pageNumber == null) {
      if (input.sections.length !== 1) return;
      sections.push({ text: section.text });
    } else {
      if (typeof pageNumber !== "number" || !Number.isSafeInteger(pageNumber) || pageNumber < 1 || pages.has(pageNumber)) return;
      pages.add(pageNumber);
      sections.push({ text: section.text, pageNumber });
    }
  }
  if (sections.some(({ text }) => text.trim())) return { documentId: input.documentId, sections };
}

function failure(error: string, status: number): Response {
  return Response.json({ error }, { status, headers });
}

async function readRequestBody(request: Request): Promise<string | undefined> {
  if (!request.body) return "";

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxRequestBytes) {
        void reader.cancel().catch(() => {});
        return undefined;
      }
      body += decoder.decode(value, { stream: true });
    }
    return body + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request): Promise<Response> {
  const access = checkAiRequest(request);
  if (access === "forbidden") return failure("forbidden", 403);
  if (access === "too-many") return failure("too_many_requests", 429);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return failure("invalid_request", 415);
  }
  if (Number(request.headers.get("content-length")) > maxRequestBytes) return failure("request_too_large", 413);

  let input: unknown;
  try {
    const body = await readRequestBody(request);
    if (body === undefined) return failure("request_too_large", 413);
    input = JSON.parse(body);
  } catch {
    return failure("invalid_request", 400);
  }

  const document = readDocument(input);
  if (!document) return failure("invalid_request", 400);
  if (!isOpenAiConfigured()) return failure("ai_unavailable", 503);

  let diagnostics: NarrativeExtractionDiagnostics | undefined;
  const report = process.env.NODE_ENV === "development"
    ? (result: NarrativeExtractionDiagnostics) => { diagnostics = result; }
    : undefined;
  try {
    const result = await openAiNarrativeExtraction.extract(document, request.signal, report);
    if (diagnostics) console.info(`[AI extraction] server ${JSON.stringify({ ...diagnostics, passedToUi: result.items.length })}`);
    return Response.json(result, { headers });
  } catch {
    if (report) {
      console.info(`[AI extraction] server ${JSON.stringify({ ...(diagnostics ?? { stage: "provider-request-failed" }), passedToUi: 0 })}`);
    }
    return failure("ai_unavailable", 502);
  }
}
