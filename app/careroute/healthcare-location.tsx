"use client";

import { useEffect, useId, useRef, useState } from "react";
import { requestBrowserLocation, validateZipCode, type BrowserLocationResult } from "./browser-location.ts";
import { useResourceLocation } from "./resource-location.tsx";

type LocationState = { status: BrowserLocationResult["status"] | "idle" | "requesting" | "cleared" | "zip-accepted" };

const locationMessage: Record<LocationState["status"], string> = {
  idle: "",
  requesting: "Waiting for your browser to provide a location…",
  located: "Location obtained successfully.",
  denied: "Location permission was denied. You can enter a ZIP code instead.",
  unavailable: "Your current location is unavailable. You can try again or enter a ZIP code.",
  "timed-out": "The location request timed out. You can try again or enter a ZIP code.",
  unsupported: "This browser does not support location sharing. You can enter a ZIP code instead.",
  cleared: "Location cleared.",
  "zip-accepted": "ZIP code format accepted.",
};

const primaryButton = "min-h-11 rounded-md bg-teal-800 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60";
const secondaryButton = "min-h-11 rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-navy hover:bg-slate-50";

export function HealthcareLocation() {
  const resourceLocation = useResourceLocation();
  const [location, setLocation] = useState<LocationState>({ status: "idle" });
  const [zipInput, setZipInput] = useState("");
  const [zipError, setZipError] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const zipId = useId();
  const zipHelpId = `${zipId}-help`;

  useEffect(() => () => pending.current?.abort(), []);

  function discardPendingRequest() {
    pending.current?.abort();
    pending.current = null;
  }

  function requestCurrentLocation() {
    if (pending.current) return;

    const request = new AbortController();
    pending.current = request;
    resourceLocation?.setZip();
    resourceLocation?.setCoordinates();
    setZipError(false);
    setLocation({ status: "requesting" });
    requestBrowserLocation(navigator.geolocation, request.signal, (result) => {
      pending.current = null;
      if (result.status === "located") resourceLocation?.setCoordinates(result.coordinates);
      setLocation({ status: result.status });
    });
  }

  function clearLocation() {
    discardPendingRequest();
    resourceLocation?.setZip();
    resourceLocation?.setCoordinates();
    setLocation({ status: "cleared" });
    setZipInput("");
    setZipError(false);
  }

  return (
    <section aria-labelledby="careroute-location-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
      <h2 id="careroute-location-heading" className="text-xl font-bold text-navy sm:text-2xl">Find Healthcare Near You</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-700">
        Sharing your location is optional. CareRoute keeps it temporarily on this page. You can choose to share your ZIP code with HRSA using Open with ZIP code, or share your location with Google using the separate nearby search button when available.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className={primaryButton} disabled={location.status === "requesting"} onClick={requestCurrentLocation}>
          Use My Current Location
        </button>
        <button type="button" className={secondaryButton} onClick={clearLocation}>Clear Location</button>
      </div>
      <form autoComplete="off" className="mt-5 max-w-sm" onSubmit={(event) => {
        event.preventDefault();
        const zip = validateZipCode(zipInput);
        setZipError(zip === undefined);
        if (!zip) return;

        discardPendingRequest();
        setZipInput(zip);
        resourceLocation?.setCoordinates();
        resourceLocation?.setZip(zip);
        setLocation({ status: "zip-accepted" });
      }}>
        <label htmlFor={zipId} className="block text-sm font-semibold text-navy">Or enter your ZIP code</label>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <input
            id={zipId}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={zipInput}
            onChange={(event) => {
              setZipInput(event.currentTarget.value);
              setZipError(false);
              if (location.status === "zip-accepted") resourceLocation?.setZip();
              if (location.status === "zip-accepted" || location.status === "cleared") setLocation({ status: "idle" });
            }}
            aria-describedby={zipHelpId}
            aria-invalid={zipError || undefined}
            className="min-h-11 w-full min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-navy"
          />
          <button type="submit" className={secondaryButton}>Use ZIP Code</button>
        </div>
        <p id={zipHelpId} className={zipError ? "mt-1 text-sm text-red-800" : "mt-1 text-sm text-slate-700"} aria-live="polite">
          {zipError ? "Enter exactly five digits for a US ZIP code." : "Enter five digits, such as 02108."}
        </p>
      </form>
      <p role="status" className="mt-2 text-sm leading-relaxed text-slate-700">{locationMessage[location.status]}</p>
    </section>
  );
}
