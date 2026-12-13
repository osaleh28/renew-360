import { isLocalDevelopment } from "./local-development-request.ts";

// AI enhancement runs on the public site, so the route only answers RENEW's own pages and
// limits how often it can be called. That keeps strangers from spending the OpenAI key.
const perVisitorLimit = 15;
const perVisitorWindowMs = 10 * 60 * 1000;
const overallLimit = 150;
const overallWindowMs = 60 * 60 * 1000;

const visitorRequests = new Map<string, number[]>();
let overallRequests: number[] = [];

export function isSameSiteRequest(request: Request): boolean {
  const host = request.headers.get("host");
  const origin = request.headers.get("origin");
  if (!host || !origin) return false;
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function visitorKey(request: Request): string {
  return request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0].trim()
    || "unknown";
}

/** Records the request and says whether it is within the limits. */
export function takeAiRequestSlot(request: Request, now = Date.now()): boolean {
  overallRequests = overallRequests.filter((time) => now - time < overallWindowMs);
  if (overallRequests.length >= overallLimit) return false;

  const key = visitorKey(request);
  const recent = (visitorRequests.get(key) ?? []).filter((time) => now - time < perVisitorWindowMs);
  if (recent.length >= perVisitorLimit) {
    visitorRequests.set(key, recent);
    return false;
  }
  recent.push(now);
  visitorRequests.set(key, recent);
  overallRequests.push(now);
  if (visitorRequests.size > 5000) visitorRequests.clear();
  return true;
}

export function resetAiRequestLimits() {
  visitorRequests.clear();
  overallRequests = [];
}

/** "allowed", "forbidden" (not from RENEW's own pages) or "too-many" (over the limits). */
export function checkAiRequest(request: Request): "allowed" | "forbidden" | "too-many" {
  if (isLocalDevelopment(request)) return "allowed";
  if (!isSameSiteRequest(request)) return "forbidden";
  return takeAiRequestSlot(request) ? "allowed" : "too-many";
}
