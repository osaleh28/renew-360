import { useEffect, useSyncExternalStore } from "react";
import { isPlaceId, type NearbyHealthcarePlace } from "../../src/lib/nearby-healthcare.ts";
import type { CareNeed } from "./care-navigation.ts";

// Google listing details live only in this page's memory, per Google's terms.
// The care route saves place IDs, and names are looked up again after a reload.
const details = new Map<string, NearbyHealthcarePlace>();
const failed = new Set<string>();
let latestSearch: { need: CareNeed; placeIds: string[] } | undefined;
let version = 0;
const listeners = new Set<() => void>();

function changed() {
  version++;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function rememberSearchResults(need: CareNeed, places: readonly NearbyHealthcarePlace[]) {
  for (const place of places) if (place.id) details.set(place.id, place);
  latestSearch = { need, placeIds: places.flatMap(({ id }) => id ? [id] : []) };
  changed();
}

export function forgetPlaceDetails() {
  details.clear();
  failed.clear();
  latestSearch = undefined;
  changed();
}

/** Re-renders when listing details or the latest search change. */
export function usePlaceDetailsVersion() {
  return useSyncExternalStore(subscribe, () => version, () => 0);
}

export function getPlaceDetail(placeId: string) {
  return details.get(placeId);
}

export function hasPlaceLookupFailed(placeId: string) {
  return failed.has(placeId);
}

export function getLatestSearch() {
  return latestSearch;
}

let pending: Promise<void> | undefined;

async function lookUp(placeIds: string[]) {
  try {
    const response = await fetch("/api/nearby-healthcare/details", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ placeIds }),
      credentials: "omit",
      cache: "no-store",
    });
    const data: unknown = response.ok ? await response.json() : undefined;
    const places = data && typeof data === "object" && "places" in data && Array.isArray(data.places) ? data.places as NearbyHealthcarePlace[] : [];
    for (const place of places) if (place.id && placeIds.includes(place.id)) details.set(place.id, place);
  } catch {
    // Shown as "details unavailable" below.
  }
  for (const placeId of placeIds) if (!details.has(placeId)) failed.add(placeId);
  changed();
}

/** Looks up names for saved Google place IDs that are not already in memory. */
export function useSavedPlaceDetails(placeIds: readonly string[]) {
  usePlaceDetailsVersion();
  const missing = [...new Set(placeIds)].filter((id) => isPlaceId(id) && !details.has(id) && !failed.has(id)).slice(0, 8);
  const key = missing.join(",");
  useEffect(() => {
    if (!key || pending) return;
    pending = lookUp(key.split(",")).finally(() => { pending = undefined; });
  }, [key]);
}
