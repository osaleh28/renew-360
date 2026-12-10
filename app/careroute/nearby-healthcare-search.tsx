"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { HealthcareSearchCategory, NearbyHealthcarePlace, SearchCoordinates } from "../../src/lib/nearby-healthcare.ts";
import { HealthcareLocation } from "./healthcare-location";
import { getResourceFinderLinks, resourceFinderCategories, type ResourceFinderCategory } from "./healthcare-resources.ts";
import { getActiveAttempt, suggestProvider, type CareNeed } from "./care-navigation.ts";
import { submitNearbySearch, type NearbySearchResult } from "./nearby-search-client.ts";
import { rememberSearchResults } from "./place-details-client.ts";
import { useCareNavigation } from "./use-care-navigation.ts";
import { ResourceLocationProvider, useResourceLocation } from "./resource-location.tsx";

type SearchState = NearbySearchResult | { status: "idle" | "loading" };
type ResourcePosition = { current: number; furthest: number };
type ResourceMove = "earlier" | "later" | "another";

const linkClass = "inline-flex min-h-11 items-center font-semibold text-teal-800 underline";
const buttonClass = "min-h-11 rounded-lg border border-slate-300 bg-surface px-3 py-2 text-left font-semibold text-navy hover:bg-slate-50";

export function moveResourceOption(position: ResourcePosition, move: ResourceMove, count: number): ResourcePosition {
  if (move === "earlier" && position.current > 0) return { ...position, current: position.current - 1 };
  if (move === "later" && position.current < position.furthest) return { ...position, current: position.current + 1 };
  if (move === "another" && position.furthest + 1 < count) {
    return { current: position.furthest + 1, furthest: position.furthest + 1 };
  }
  return position;
}

function ResourceOptions({ options }: { options: ReactNode[] }) {
  const [position, setPosition] = useState<ResourcePosition>({ current: 0, furthest: 0 });
  const { current, furthest } = position;
  const hasUnseen = furthest + 1 < options.length;
  const move = (action: ResourceMove) => setPosition((previous) => moveResourceOption(previous, action, options.length));

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-surface p-3 text-sm">
      <p className="text-slate-700" role="status">Option {current + 1} of {options.length}{!hasUnseen && " · No unviewed options remain."}</p>
      {options[current]}
      {options.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${buttonClass} disabled:cursor-not-allowed disabled:text-slate-500`} disabled={!hasUnseen} onClick={() => move("another")}>
            This option didn&apos;t work — show another
          </button>
          {current > 0 && <button type="button" className={buttonClass} onClick={() => move("earlier")}>Earlier option</button>}
          {current < furthest && <button type="button" className={buttonClass} onClick={() => move("later")}>Next viewed option</button>}
        </div>
      )}
    </div>
  );
}

export function getNearbySearchMessage(state: SearchState): string {
  switch (state.status) {
    case "idle": return "";
    case "loading": return "Searching nearby…";
    case "unavailable": return "Live search is currently unavailable. Use the official directory links below.";
    case "rate-limited": return "The demo search limit has been reached. Try later or use the official directory links below.";
    case "failed": return "Search could not be completed. Try again or use the official directory links below.";
    case "results": return state.places.length ? "Nearby listings from Google Maps" : "No nearby listings were returned. Try the official directory links below.";
  }
}

function AddToRoute({ placeId, need, patientId }: { placeId: string; need: CareNeed; patientId?: string }) {
  const { navigation, apply } = useCareNavigation(patientId);
  const [feedback, setFeedback] = useState("");
  if (!navigation) return null;
  const tried = navigation.attempts.some(({ provider }) => provider.source === "google" && provider.placeId === placeId);
  const busy = Boolean(getActiveAttempt(navigation));
  return (
    <div className="pt-1">
      <button type="button" className={`${buttonClass} disabled:cursor-not-allowed disabled:text-slate-500`} disabled={tried || busy}
        onClick={() => {
          const result = apply((current) => suggestProvider(current, crypto.randomUUID(), need, { source: "google", placeId }, Date.now()));
          setFeedback(result === "saved" ? "Added. Track it in My Care Route above." : "Could not add this listing.");
        }}>
        {tried ? "Already in my care route" : "Add to my care route"}
      </button>
      {busy && !tried && <p className="text-xs text-slate-600">Finish or close your current attempt in My Care Route first.</p>}
      <p role="status" className="text-xs text-slate-700">{feedback}{feedback && <a href="#care-route" className="ml-1 underline">Go to My Care Route</a>}</p>
    </div>
  );
}

function NearbyPlace({ place, need, patientId }: { place: NearbyHealthcarePlace; need: CareNeed; patientId?: string }) {
  return (
    <div className="space-y-1 wrap-anywhere text-slate-700">
      <h4 className="font-semibold text-navy">{place.name}</h4>
      {place.address && <p>{place.address}</p>}
      {place.phone && <p>Phone: {place.phone}</p>}
      {place.mapsUrl && <a href={place.mapsUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
        Directions and contact details in Google Maps<span className="sr-only"> for {place.name} (new tab)</span>
      </a>}
      {place.attributions.map(({ provider, url }, index) => (
        <p key={index} className="text-xs">Source: {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="underline">{provider}</a> : provider}</p>
      ))}
      {place.id && <AddToRoute placeId={place.id} need={need} patientId={patientId} />}
    </div>
  );
}

function NearbySearch({ category, coordinates, patientId }: {
  category: HealthcareSearchCategory; coordinates: SearchCoordinates; patientId?: string;
}) {
  const need: CareNeed = category === "pharmacies" ? "pharmacy" : "clinic";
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
    if (!controller.signal.aborted) {
      setState(result);
      if (result.status === "results") rememberSearchResults(need, result.places);
    }
    pending.current = null;
  }

  const places = state.status === "results" ? [...new Map(state.places.map((place) =>
    [JSON.stringify([place.name.trim().toLowerCase(), place.address?.trim().toLowerCase() ?? place.mapsUrl]), place])).values()] : [];

  return (
    <div className="space-y-2">
      <p id={consentId} className="text-sm text-slate-700">Searching shares your current coordinates and search category with Google. Patient information stays out of the request.</p>
      <button type="button" aria-describedby={consentId} onClick={() => void search()} disabled={state.status === "loading"}
        className="min-h-11 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-ink hover:bg-teal-900 disabled:opacity-60">
        Share location and search
      </button>
      <p role="status" className="text-sm font-medium text-slate-700">{getNearbySearchMessage(state)}</p>
      {places.length > 0 && (
        <>
          <div className="w-fit px-[10px] pt-[10px] pb-[5px]">
            <Image src="/google-maps-attribution.png" width={98} height={18} unoptimized alt="Google Maps" />
          </div>
          <p className="text-sm text-slate-700">Google Maps supplies these general listings. Contact the provider to confirm prices, Medicaid acceptance, services, and availability.</p>
          <ResourceOptions options={places.map((place) => <NearbyPlace key={place.id ?? `${place.name}|${place.address ?? place.mapsUrl}`} place={place} need={need} patientId={patientId} />)} />
        </>
      )}
    </div>
  );
}

function FindResourcesContent({ liveSearchEnabled, patientId }: { liveSearchEnabled: boolean; patientId?: string }) {
  const location = useResourceLocation();
  const [category, setCategory] = useState<ResourceFinderCategory>("low-cost");
  const searchCategory = resourceFinderCategories[category].search;
  const canSearch = liveSearchEnabled && searchCategory !== undefined;
  const { coordinates, zip } = location ?? {};
  const directories = getResourceFinderLinks(category, zip);
  const zipNotice = directories.some(({ zipHref }) => zipHref)
    ? "Open the HRSA option with your ZIP code to search its directory."
    : "Enter your ZIP code on the directory's website or share it when you call.";

  return (
    <section id="find-resources" aria-labelledby="careroute-plan-heading" className="space-y-4 rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm sm:p-8">
      <h2 id="careroute-plan-heading" className="text-xl font-bold text-navy sm:text-2xl">Find Resources</h2>
      <label className="grid max-w-sm gap-1 text-sm font-semibold text-navy">
        Resource category
        <select value={category} onChange={(event) => {
          const selected = event.currentTarget.value;
          if (Object.hasOwn(resourceFinderCategories, selected)) setCategory(selected as ResourceFinderCategory);
        }} className="min-h-11 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base">
          {Object.entries(resourceFinderCategories).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {!canSearch && <p role="status" className="text-sm text-slate-700">
        {liveSearchEnabled ? "Live transportation listings are unavailable. Use the official directories below to ask about local assistance."
          : "Live resource search is unavailable. You can still use the official directories below."}
      </p>}
      <HealthcareLocation gpsEnabled={canSearch} />
      {zip && <p role="status" className="text-sm text-slate-700">{zipNotice}</p>}
      {canSearch && coordinates && <NearbySearch key={JSON.stringify([category, coordinates])} category={searchCategory} coordinates={coordinates} patientId={patientId} />}
      <div className="space-y-2">
        <h3 className="font-bold text-navy">Official directories and assistance</h3>
        <p className="text-sm text-slate-700">Use these public resources to find options. Confirm services, eligibility, and availability directly.</p>
        <ResourceOptions key={category} options={directories.map(({ name, href, zipHref, description }) => (
          <div key={name}>
            <a href={href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className={linkClass}>
              {name}<span className="sr-only"> (new tab)</span>
            </a>
            <p className="text-slate-700">{description}</p>
            {zipHref && <a href={zipHref} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className={linkClass}>
              Open with ZIP code<span className="sr-only"> on {name} (new tab)</span>
            </a>}
          </div>
        ))} />
      </div>
      <a href="/nearby-healthcare-privacy" className={`text-sm ${linkClass}`}>Location search terms and privacy</a>
    </section>
  );
}

export function ResourceFinder({ liveSearchEnabled, patientId }: { liveSearchEnabled: boolean; patientId?: string }) {
  return <ResourceLocationProvider><FindResourcesContent liveSearchEnabled={liveSearchEnabled} patientId={patientId} /></ResourceLocationProvider>;
}
