import { isSameOriginRequest } from "../../../../src/lib/same-origin-request.ts";
import { getPlaceDetails, readNearbyHealthcareConfig, reservePlaceDetails } from "../../../../src/lib/google-places.ts";
import { isPlaceId } from "../../../../src/lib/nearby-healthcare.ts";

// Looks up the names of Google listings saved in a care route. The browser saves only place IDs,
// as Google's terms allow, and holds the returned details in memory.
const headers = { "Cache-Control": "no-store" };
const maximumBodyBytes = 4096;
const maximumPlaceIds = 8;

function fail(error: string, status: number) {
  return Response.json({ error }, { status, headers });
}

async function readBody(request: Request): Promise<unknown> {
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

  const input = await readBody(request);
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).length !== 1 ||
    !("placeIds" in input) || !Array.isArray(input.placeIds) || input.placeIds.length === 0 ||
    input.placeIds.length > maximumPlaceIds || !input.placeIds.every(isPlaceId)) return fail("invalid_request", 400);

  try {
    if (!await reservePlaceDetails(config, request.signal)) return fail("rate_limited", 429);
  } catch {
    return fail("unavailable", 503);
  }
  try {
    return Response.json({ places: await getPlaceDetails(config, [...new Set(input.placeIds)], request.signal) }, { headers });
  } catch {
    return fail("lookup_failed", 502);
  }
}
