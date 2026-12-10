export const healthcareSearchCategories = {
  clinics: "Clinics and health centers",
  pharmacies: "Pharmacies",
  "primary-care": "Primary care options",
} as const;

export type HealthcareSearchCategory = keyof typeof healthcareSearchCategories;
export type SearchCoordinates = { latitude: number; longitude: number };

export type NearbyHealthcarePlace = {
  name: string;
  address?: string;
  mapsUrl?: string;
  attributions: { provider: string; url?: string }[];
};

export function isHealthcareSearchCategory(value: unknown): value is HealthcareSearchCategory {
  return typeof value === "string" && Object.hasOwn(healthcareSearchCategories, value);
}

export function isSearchCoordinates(latitude: unknown, longitude: unknown): boolean {
  return typeof latitude === "number" && Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
    typeof longitude === "number" && Number.isFinite(longitude) && Math.abs(longitude) <= 180;
}
