"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { healthcareSearchCategories, isHealthcareSearchCategory, type HealthcareSearchCategory, type SearchCoordinates } from "../../src/lib/nearby-healthcare.ts";
import { submitNearbySearch, type NearbySearchResult } from "./nearby-search-client.ts";
import { useResourceLocation } from "./resource-location.tsx";

type SearchState = NearbySearchResult | { status: "idle" | "loading" };

function NearbySearchForm({ coordinates }: { coordinates: SearchCoordinates }) {
  const [category, setCategory] = useState<HealthcareSearchCategory>("clinics");
  const [state, setState] = useState<SearchState>({ status: "idle" });
  const pending = useRef<AbortController | null>(null);
  const consentId = useId();
  useEffect(() => () => pending.current?.abort(), []);

  async function search() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setState({ status: "loading" });
    const result = await submitNearbySearch(category, coordinates, true, controller.signal);
    if (!controller.signal.aborted) setState(result);
    pending.current = null;
  }

  const message = state.status === "loading" ? "Searching nearby…"
    : state.status === "unavailable" ? "Live search is currently unavailable. Use the official resource links below."
      : state.status === "rate-limited" ? "The demo search limit has been reached. Try again later or use the official resource links below."
        : state.status === "failed" ? "Search could not be completed. Try again or use the official resource links below."
          : state.status === "results" && !state.places.length ? "No matching places were returned. Try a different category or check the official resources."
            : state.status === "results" ? `${state.places.length} ${state.places.length === 1 ? "listing" : "listings"} returned.` : "";

  return (
    <div className="mt-3 space-y-3">
      <label className="grid max-w-sm gap-1 text-sm font-semibold text-navy">
        What are you looking for?
        <select value={category} disabled={state.status === "loading"} onChange={(event) => {
          const value = event.currentTarget.value;
          if (!isHealthcareSearchCategory(value)) return;
          setCategory(value);
          setState({ status: "idle" });
        }} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base">
          {Object.entries(healthcareSearchCategories).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </label>
      <p className="text-sm text-slate-700">The primary care category may include general doctor and clinic listings. Ask the provider which services it offers.</p>
      <p id={consentId} className="text-sm text-slate-700">If you choose to search, Google receives your current location coordinates and the search category. Your patient information stays out of the request.</p>
      <button type="button" aria-describedby={consentId} onClick={() => void search()} disabled={state.status === "loading"}
        className="min-h-11 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60">
        Share location and search
      </button>
      <p role="status" className="text-sm text-slate-700">{message}</p>
      {state.status === "results" && state.places.length > 0 && (
        <div className="rounded-xl border border-slate-300 bg-white p-4">
          <div className="w-fit px-[10px] pt-[10px] pb-[5px]">
            <Image src="/google-maps-attribution.png" width={98} height={18} unoptimized alt="Google Maps" />
          </div>
          <p className="text-sm text-slate-700">Confirm services, insurance, and availability directly with the provider.</p>
          <ul className="mt-2 divide-y divide-slate-200">
            {state.places.map((place, index) => (
              <li key={index} className="space-y-1 py-3 text-sm wrap-anywhere text-slate-700">
                <h3 className="font-semibold text-navy">{place.name}</h3>
                {place.address && <p>{place.address}</p>}
                {place.mapsUrl && <a href={place.mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-teal-800 underline">Open in Google Maps<span className="sr-only"> for {place.name} (new tab)</span></a>}
                {place.attributions.map(({ provider, url }, index) => (
                  <p key={index} className="text-xs">Source {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="underline">{provider}</a> : provider}</p>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function NearbyHealthcareSearch({ enabled }: { enabled: boolean }) {
  const location = useResourceLocation();
  const coordinates = location?.coordinates;
  return (
    <section aria-labelledby="nearby-healthcare-heading" className="space-y-2 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
      <h2 id="nearby-healthcare-heading" className="text-xl font-bold text-navy sm:text-2xl">Search Nearby Healthcare</h2>
      {enabled ? (coordinates ? <NearbySearchForm key={`${coordinates.latitude},${coordinates.longitude}`} coordinates={coordinates} />
        : <p className="text-sm text-slate-700">{location?.zip ? "Live search uses your current location. Use supported official resource links to search by ZIP code."
          : "Use My Current Location above to make nearby search available. Sharing it with Google is a separate choice."}</p>)
        : <p className="text-sm text-slate-700">Live search is unavailable in this demo. Official resource links are available for supported barriers, including ZIP search where offered.</p>}
      <div className="flex flex-wrap gap-x-4">
        <a href="#careroute-plan-heading" className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-800 underline">Find official resources in CareRoute</a>
        <a href="/nearby-healthcare-privacy" className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-800 underline">Location search terms and privacy</a>
      </div>
    </section>
  );
}
