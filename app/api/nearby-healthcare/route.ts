import { isSameOriginRequest } from "../../../src/lib/same-origin-request.ts";
import { findNearbyHealthcare, readNearbyHealthcareConfig, reserveNearbySearch } from "../../../src/lib/google-places.ts";
import { isHealthcareSearchCategory, isSearchCoordinates } from "../../../src/lib/nearby-healthcare.ts";

const headers = { "Cache-Control": "no-store" };
const maximumBodyBytes = 512;

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers });
}

async function readSearchRequest(request: Request): Promise<unknown> {
  if (!request.body || Number(request.headers.get("content-length")) > maximumBodyBytes) return;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximumBodyBytes) {
        void reader.cancel().catch(() => {});
        return;
      }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } catch {
    return;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  const config = readNearbyHealthcareConfig();
  if (!config) return fail("unavailable", 404);
  if (!isSameOriginRequest(request)) return fail("invalid_request", 403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return fail("invalid_request", 415);

  const input = await readSearchRequest(request);
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).length !== 4 ||
    !("consented" in input) || input.consented !== true || !("category" in input) || !isHealthcareSearchCategory(input.category) ||
    !("latitude" in input) || !("longitude" in input) || typeof input.latitude !== "number" || typeof input.longitude !== "number" ||
    !isSearchCoordinates(input.latitude, input.longitude)) return fail("invalid_request", 400);

  try {
    if (!await reserveNearbySearch(config, request.signal)) return fail("rate_limited", 429);
  } catch {
    return fail("unavailable", 503);
  }
  try {
    request.signal.throwIfAborted();
    const places = await findNearbyHealthcare(config, input.category, { latitude: input.latitude, longitude: input.longitude }, request.signal);
    return Response.json({ places }, { headers });
  } catch {
    return fail("search_failed", 502);
  }
}
