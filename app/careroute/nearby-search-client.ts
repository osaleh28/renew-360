import { isHealthcareSearchCategory, isSearchCoordinates, type HealthcareSearchCategory, type NearbyHealthcarePlace, type SearchCoordinates } from "../../src/lib/nearby-healthcare.ts";

export type NearbySearchResult =
  | { status: "results"; places: NearbyHealthcarePlace[] }
  | { status: "unavailable" | "rate-limited" | "failed" };

export async function submitNearbySearch(
  category: HealthcareSearchCategory,
  location: SearchCoordinates | undefined,
  consented: boolean,
  signal: AbortSignal,
): Promise<NearbySearchResult> {
  if (!consented || !isHealthcareSearchCategory(category) || !location ||
    !isSearchCoordinates(location.latitude, location.longitude) || signal.aborted) return { status: "unavailable" };
  try {
    const { latitude, longitude } = location;
    const response = await fetch("/api/nearby-healthcare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category, latitude, longitude, consented: true }),
      credentials: "omit",
      signal,
      cache: "no-store",
    });
    if (response.status === 429) return { status: "rate-limited" };
    if (response.status === 404 || response.status === 503) return { status: "unavailable" };
    if (!response.ok) return { status: "failed" };
    const data = await response.json() as { places?: NearbyHealthcarePlace[] };
    return Array.isArray(data?.places) ? { status: "results", places: data.places } : { status: "failed" };
  } catch {
    return { status: "failed" };
  }
}
