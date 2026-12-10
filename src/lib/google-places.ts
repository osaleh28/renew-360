import "server-only";
import type { HealthcareSearchCategory, NearbyHealthcarePlace, SearchCoordinates } from "./nearby-healthcare.ts";

const googleEndpoint = "https://places.googleapis.com/v1/places:searchNearby";
const fieldMask = "places.displayName,places.formattedAddress,places.googleMapsUri,places.attributions";
const radiusMeters = 8000;
const maximumPlaces = 5;

// Google Places (New), Table A. Google does not provide a primary-care specialty filter here.
const placeTypes: Record<HealthcareSearchCategory, string[]> = {
  clinics: ["medical_clinic", "medical_center"],
  pharmacies: ["pharmacy"],
  "primary-care": ["doctor", "medical_clinic"],
};

export function readNearbyHealthcareConfig(env: NodeJS.ProcessEnv = process.env) {
  const apiKey = env.GOOGLE_PLACES_API_KEY?.trim();
  const limiterToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const endpoint = env.UPSTASH_REDIS_REST_URL?.trim();
  if (env.GOOGLE_PLACES_LIVE_SEARCH !== "true" || !apiKey || !limiterToken || !endpoint) return;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || !url.hostname.endsWith(".upstash.io") || url.port ||
      url.username || url.password || url.search || url.hash || url.pathname !== "/") return;
    return { apiKey, limiterToken, limiterUrl: url.href };
  } catch {
    return;
  }
}

type NearbyHealthcareConfig = NonNullable<ReturnType<typeof readNearbyHealthcareConfig>>;

// Both limits are claimed in one atomic Redis operation shared by all server instances.
const limitScript = `
local minute = tonumber(redis.call('GET', KEYS[1]) or '0')
local day = tonumber(redis.call('GET', KEYS[2]) or '0')
if minute >= 5 or day >= 25 then return 0 end
if redis.call('INCR', KEYS[1]) == 1 then redis.call('EXPIRE', KEYS[1], 120) end
if redis.call('INCR', KEYS[2]) == 1 then redis.call('EXPIRE', KEYS[2], 172800) end
return 1`;

export async function reserveNearbySearch(config: NearbyHealthcareConfig, signal: AbortSignal) {
  const now = Date.now();
  const minuteKey = `{renew360-nearby-healthcare}:minute:${Math.floor(now / 60_000)}`;
  const dayKey = `{renew360-nearby-healthcare}:day:${Math.floor(now / 86_400_000)}`;
  const response = await fetch(config.limiterUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.limiterToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(["EVAL", limitScript, "2", minuteKey, dayKey]),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(2500)]),
  });
  if (!response.ok) throw new Error("Usage limit unavailable");
  const payload: unknown = await response.json();
  if (!isObject(payload) || "error" in payload || (payload.result !== 0 && payload.result !== 1)) throw new Error("Usage limit unavailable");
  return payload.result === 1;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function httpsUrl(value: unknown): URL | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url;
  } catch {
    return;
  }
}

function readPlace(value: unknown): NearbyHealthcarePlace | undefined {
  if (!isObject(value) || !isObject(value.displayName)) return;
  const name = text(value.displayName.text);
  if (!name) return;
  const maps = httpsUrl(value.googleMapsUri);
  const mapsUrl = maps && !maps.port && (maps.hostname === "maps.google.com" ||
    (maps.hostname === "www.google.com" && /^\/maps(?:\/|$)/.test(maps.pathname))) ? maps.href : undefined;
  const attributions = Array.isArray(value.attributions) ? value.attributions.flatMap((entry: unknown) => {
    const provider = isObject(entry) ? text(entry.provider) : undefined;
    return provider && isObject(entry) ? [{ provider, url: httpsUrl(entry.providerUri)?.href }] : [];
  }) : [];
  return { name, address: text(value.formattedAddress), mapsUrl, attributions };
}

export async function findNearbyHealthcare(
  config: NearbyHealthcareConfig,
  category: HealthcareSearchCategory,
  center: SearchCoordinates,
  signal: AbortSignal,
): Promise<NearbyHealthcarePlace[]> {
  const response = await fetch(googleEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": config.apiKey, "X-Goog-FieldMask": fieldMask },
    body: JSON.stringify({
      includedTypes: placeTypes[category],
      maxResultCount: maximumPlaces,
      rankPreference: "DISTANCE",
      locationRestriction: { circle: { center, radius: radiusMeters } },
    }),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  if (!response.ok) throw new Error("Place search unavailable");
  const payload: unknown = await response.json();
  if (!isObject(payload) || "error" in payload || (payload.places !== undefined && !Array.isArray(payload.places))) throw new Error("Invalid places response");
  return (payload.places ?? []).slice(0, maximumPlaces).flatMap((item: unknown) => {
    const place = readPlace(item);
    return place ? [place] : [];
  });
}
