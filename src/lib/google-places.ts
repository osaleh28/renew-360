import "server-only";
import { isPlaceId, type HealthcareSearchCategory, type NearbyHealthcarePlace, type SearchCoordinates } from "./nearby-healthcare.ts";

const googleEndpoint = "https://places.googleapis.com/v1/places:searchNearby";
const fieldMask = "places.id,places.displayName,places.formattedAddress,places.googleMapsUri,places.attributions";
const detailsEndpoint = "https://places.googleapis.com/v1/places/";
const detailsFieldMask = "id,displayName,formattedAddress,googleMapsUri,attributions";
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
  if (env.GOOGLE_PLACES_LIVE_SEARCH !== "true" || !apiKey) return;
  const includePhone = env.GOOGLE_PLACES_INCLUDE_PHONE === "true";
  if (!limiterToken && !endpoint && env.NODE_ENV === "development") {
    // Local development only: one process, so an in-memory counter with the same limits is enough.
    return { apiKey, limiterToken: undefined, limiterUrl: undefined, includePhone };
  }
  if (!limiterToken || !endpoint) return;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || !url.hostname.endsWith(".upstash.io") || url.port ||
      url.username || url.password || url.search || url.hash || url.pathname !== "/") return;
    return { apiKey, limiterToken, limiterUrl: url.href, includePhone };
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

// Re-looking up saved place IDs has its own, separate budget so it never uses up searches.
const detailsLimitScript = limitScript.replace("minute >= 5 or day >= 25", "minute >= 20 or day >= 100");
const memoryCounters = new Map<string, number>();

function reserveInMemory(bucket: string, perMinute: number, perDay: number, now: number) {
  const minuteKey = `${bucket}:minute:${Math.floor(now / 60_000)}`;
  const dayKey = `${bucket}:day:${Math.floor(now / 86_400_000)}`;
  for (const key of memoryCounters.keys()) if (key !== minuteKey && key !== dayKey && key.startsWith(bucket + ":")) memoryCounters.delete(key);
  const minute = memoryCounters.get(minuteKey) ?? 0;
  const day = memoryCounters.get(dayKey) ?? 0;
  if (minute >= perMinute || day >= perDay) return false;
  memoryCounters.set(minuteKey, minute + 1);
  memoryCounters.set(dayKey, day + 1);
  return true;
}

export async function reservePlaceDetails(config: NearbyHealthcareConfig, signal: AbortSignal) {
  return reserve(config, signal, "renew360-place-details", detailsLimitScript, 20, 100);
}

export async function reserveNearbySearch(config: NearbyHealthcareConfig, signal: AbortSignal) {
  return reserve(config, signal, "renew360-nearby-healthcare", limitScript, 5, 25);
}

async function reserve(config: NearbyHealthcareConfig, signal: AbortSignal, bucket: string, script: string, perMinute: number, perDay: number) {
  const now = Date.now();
  if (!config.limiterUrl) return reserveInMemory(bucket, perMinute, perDay, now);
  const minuteKey = `{${bucket}}:minute:${Math.floor(now / 60_000)}`;
  const dayKey = `{${bucket}}:day:${Math.floor(now / 86_400_000)}`;
  const response = await fetch(config.limiterUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.limiterToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(["EVAL", script, "2", minuteKey, dayKey]),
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
  const id = text(value.id);
  return {
    ...(id && isPlaceId(id) ? { id } : {}),
    name, address: text(value.formattedAddress), phone: text(value.nationalPhoneNumber), mapsUrl, attributions,
  };
}

/** Looks up places by their saved IDs. Google allows storing place IDs, not names or addresses. */
export async function getPlaceDetails(config: NearbyHealthcareConfig, placeIds: readonly string[], signal: AbortSignal) {
  const places = await Promise.all(placeIds.map(async (placeId) => {
    if (!isPlaceId(placeId)) return undefined;
    const response = await fetch(detailsEndpoint + encodeURIComponent(placeId), {
      method: "GET",
      headers: { "X-Goog-Api-Key": config.apiKey, "X-Goog-FieldMask": detailsFieldMask },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    });
    if (!response.ok) return undefined;
    const place = readPlace(await response.json());
    return place?.id === placeId ? place : undefined;
  }));
  return places.filter((place) => place !== undefined);
}

export async function findNearbyHealthcare(
  config: NearbyHealthcareConfig,
  category: HealthcareSearchCategory,
  center: SearchCoordinates,
  signal: AbortSignal,
): Promise<NearbyHealthcarePlace[]> {
  const response = await fetch(googleEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": config.apiKey,
      "X-Goog-FieldMask": config.includePhone ? fieldMask + ",places.nationalPhoneNumber" : fieldMask,
    },
    body: JSON.stringify({
      // Match the main type only, so dentists or therapists tagged "medical clinic" are left out.
      includedPrimaryTypes: placeTypes[category],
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
