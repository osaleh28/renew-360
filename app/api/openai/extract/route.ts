import { matchesNarrativeDemo, narrativeDemo } from "@/src/data/narrative-demo";
import { isLocalDevelopment } from "@/src/lib/local-development-request";
import { isOpenAiConfigured } from "@/src/lib/openai-config";
import { openAiNarrativeExtraction, type NarrativeExtractionDiagnostics } from "@/src/lib/openai-narrative-extraction";

const headers = { "Cache-Control": "no-store" };
const maxRequestBytes = 4096;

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
  if (!isLocalDevelopment(request)) return new Response(null, { status: 404, headers });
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

  if (!input || typeof input !== "object" || Object.keys(input).length !== 3 ||
      !("confirmed" in input) || input.confirmed !== true ||
      !("documentId" in input) || typeof input.documentId !== "string" || !input.documentId.trim() ||
      !("sections" in input) || !Array.isArray(input.sections) || input.sections.length !== 1) {
    return failure("invalid_request", 400);
  }
  const [section] = input.sections;
  if (!section || typeof section !== "object" || Object.keys(section).length !== 2 ||
      typeof section.text !== "string" || !section.text.trim() || !Number.isSafeInteger(section.pageNumber)) {
    return failure("invalid_request", 400);
  }
  if (input.documentId !== narrativeDemo.documentId || !matchesNarrativeDemo([section])) {
    return failure("unsupported_document", 422);
  }
  if (!isOpenAiConfigured()) return failure("ai_unavailable", 503);

  let diagnostics: NarrativeExtractionDiagnostics | undefined;
  const report = process.env.NODE_ENV === "development"
    ? (result: NarrativeExtractionDiagnostics) => { diagnostics = result; }
    : undefined;
  try {
    const result = await openAiNarrativeExtraction.extract(narrativeDemo, request.signal, report);
    if (diagnostics) console.info(`[AI extraction] server ${JSON.stringify({ ...diagnostics, passedToUi: result.items.length })}`);
    return Response.json(result, { headers });
  } catch {
    if (report) {
      console.info(`[AI extraction] server ${JSON.stringify({ ...(diagnostics ?? { stage: "provider-request-failed" }), passedToUi: 0 })}`);
    }
    return failure("ai_unavailable", 502);
  }
}
