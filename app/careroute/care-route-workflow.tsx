"use client";

import Image from "next/image";
import { useId, useState } from "react";
import type { Patient } from "../../src/types/patient";
import {
  currentLevel, directoryPathways, getActiveAttempt, getConcernStatus, getNextLevel, getNextPathways, getUnsuccessfulEvent,
  hasReportedVisit, isUnsuccessful, navigationLevels, reportProgress, reportUnsuccessful, setConcernStatus, simulateVerification,
  suggestProvider, unsuccessfulReasons, type CareAttempt, type CareNavigation, type CareNeed, type NavigationEvent,
  type PathwaySuggestion, type ProviderRef, type UnsuccessfulReason,
} from "./care-navigation.ts";
import { UrgencyBadge } from "./finding-urgency.tsx";
import { getLatestSearch, getPlaceDetail, hasPlaceLookupFailed, usePlaceDetailsVersion, useSavedPlaceDetails } from "./place-details-client.ts";
import { useCareNavigation, useMedicationConcerns, type MedicationConcern } from "./use-care-navigation.ts";

type Apply = ReturnType<typeof useCareNavigation>["apply"];

const primaryButton = "min-h-11 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-ink hover:bg-teal-900 disabled:opacity-60";
const secondaryButton = "min-h-11 rounded-lg border border-slate-300 bg-surface px-3 py-2 text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-60";
const linkClass = "inline-flex min-h-11 items-center font-semibold text-teal-800 underline";
const needLabels: Record<CareNeed, string> = { clinic: "Clinic or health center", pharmacy: "Pharmacy" };

function formatTime(at: number) {
  return new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function formatDate(date: string) {
  return new Date(date + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
}

function GoogleAttribution() {
  return <Image src="/google-maps-attribution.png" width={98} height={18} unoptimized alt="Google Maps" />;
}

export function ProviderName({ provider, withDetails = false }: { provider: ProviderRef; withDetails?: boolean }) {
  usePlaceDetailsVersion();
  if (provider.source === "directory") {
    const pathway = directoryPathways[provider.directoryId];
    return (
      <div className="min-w-0 wrap-anywhere">
        <p className="font-semibold text-navy">{pathway.name}</p>
        {withDetails && <>
          <p className="text-slate-700">{pathway.description}</p>
          <a href={pathway.href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className={linkClass}>
            Open directory<span className="sr-only"> for {pathway.name} (new tab)</span>
          </a>
        </>}
      </div>
    );
  }
  const place = getPlaceDetail(provider.placeId);
  if (!place) {
    const fallback = `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(provider.placeId)}`;
    return (
      <div className="min-w-0">
        <p className="font-semibold text-navy">{hasPlaceLookupFailed(provider.placeId) ? "Google Maps listing" : "Loading listing…"}</p>
        {withDetails && <a href={fallback} target="_blank" rel="noopener noreferrer" className={linkClass}>View in Google Maps<span className="sr-only"> (new tab)</span></a>}
      </div>
    );
  }
  return (
    <div className="min-w-0 space-y-1 wrap-anywhere">
      <p className="font-semibold text-navy">{place.name}</p>
      {withDetails && <>
        {place.address && <p className="text-slate-700">{place.address}</p>}
        {place.phone && <p className="text-slate-700">Phone: {place.phone}</p>}
        {place.mapsUrl && <a href={place.mapsUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
          Directions and contact details<span className="sr-only"> for {place.name} in Google Maps (new tab)</span>
        </a>}
        <div className="w-fit pt-1"><GoogleAttribution /></div>
      </>}
    </div>
  );
}

function eventFor(attempt: CareAttempt, level: string): NavigationEvent | undefined {
  return attempt.events.find((event) => event.type === level);
}

function Ladder({ attempt }: { attempt: CareAttempt }) {
  const reached = currentLevel(attempt);
  const reachedIndex = navigationLevels.findIndex(({ level }) => level === reached);
  const failure = getUnsuccessfulEvent(attempt);
  return (
    <ol className="mt-3 space-y-2" aria-label="Care connection progress">
      {navigationLevels.map(({ level, label, basis }, index) => {
        const event = eventFor(attempt, level);
        const done = index <= reachedIndex && event;
        const failedHere = failure?.level === level;
        const icon = failedHere ? "✕" : done ? "✓" : "○";
        const iconStyle = failedHere ? "bg-rose-100 text-rose-800" : done ? (level === "verified" ? "bg-violet-100 text-violet-800" : "bg-teal-100 text-teal-800") : "bg-slate-100 text-slate-500";
        return (
          <li key={level} className="flex gap-3">
            <span aria-hidden="true" className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${iconStyle}`}>{icon}</span>
            <div className="min-w-0">
              <p className={done ? "font-semibold text-navy" : "text-slate-600"}>
                {label}
                <span className="sr-only">{failedHere ? " · did not work" : done ? " · done" : " · not yet"}</span>
              </p>
              {done && event && (
                <p className="text-xs text-slate-700">
                  {level === "verified"
                    ? <span className="font-semibold text-violet-800">SIMULATED · demo only, not a real confirmation · </span>
                    : <span>{basis} · </span>}
                  {formatTime(event.at)}
                  {event.type === "scheduled" && event.appointmentDate && ` · Appointment ${formatDate(event.appointmentDate)}`}
                </p>
              )}
              {failedHere && failure && (
                <p className="text-xs font-medium text-rose-800">Did not work: {unsuccessfulReasons[failure.reason]} · Reported by patient · {formatTime(failure.at)}</p>
              )}
              {!done && !failedHere && level === "verified" && (
                <p className="text-xs text-slate-600">Requires a clinic or health plan. This prototype can only simulate it.</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function UnsuccessfulForm({ attempt, apply, onDone }: { attempt: CareAttempt; apply: Apply; onDone: (message: string) => void }) {
  const level = currentLevel(attempt);
  const [reason, setReason] = useState<UnsuccessfulReason>(level === "scheduled" ? "cancelled" : "not-accepting");
  const selectId = useId();
  return (
    <form className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3" onSubmit={(event) => {
      event.preventDefault();
      const result = apply((current) => reportUnsuccessful(current, attempt.id, reason, Date.now()));
      onDone(result === "saved" ? "Recorded. This attempt is kept in your history, and your route continues below." : "Could not record this. Try again.");
    }}>
      <label htmlFor={selectId} className="block font-semibold text-navy">What happened?</label>
      <select id={selectId} value={reason} onChange={(event) => setReason(event.currentTarget.value as UnsuccessfulReason)}
        className="mt-1 min-h-11 w-full max-w-sm rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base">
        {Object.entries(unsuccessfulReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <button type="submit" className={`mt-2 ${primaryButton}`}>Record and find another option</button>
    </form>
  );
}

function ActiveAttempt({ attempt, apply }: { attempt: CareAttempt; apply: Apply }) {
  const next = getNextLevel(attempt);
  const [showFailure, setShowFailure] = useState(false);
  const [appointmentDate, setAppointmentDate] = useState("");
  const [feedback, setFeedback] = useState("");
  const dateId = useId();
  const level = currentLevel(attempt);
  const canFail = level !== "visited" && level !== "verified";

  function report(target: "contacted" | "scheduled" | "visited") {
    const result = apply((current) => reportProgress(current, attempt.id, target, Date.now(), appointmentDate || undefined));
    setFeedback(result === "saved" ? "Saved as reported by you." : "Could not save. Try again.");
    setShowFailure(false);
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-canvas p-4 text-sm">
      <p className="text-xs font-semibold tracking-wide text-teal-900 uppercase">Current attempt · {needLabels[attempt.need]}</p>
      <div className="mt-1"><ProviderName provider={attempt.provider} withDetails /></div>
      <Ladder attempt={attempt} />

      <div className="mt-4 flex flex-wrap items-end gap-2">
        {next === "contacted" && <button type="button" className={primaryButton} onClick={() => report("contacted")}>I reached them</button>}
        {next === "scheduled" && <>
          <label htmlFor={dateId} className="grid gap-1 font-semibold text-navy">
            Appointment date (optional)
            <input id={dateId} type="date" value={appointmentDate} onChange={(event) => setAppointmentDate(event.currentTarget.value)}
              className="min-h-11 rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base font-normal" />
          </label>
          <button type="button" className={primaryButton} onClick={() => report("scheduled")}>Appointment scheduled</button>
        </>}
        {next === "visited" && <button type="button" className={primaryButton} onClick={() => report("visited")}>I went to my visit</button>}
        {canFail && <button type="button" className={secondaryButton} aria-expanded={showFailure} onClick={() => setShowFailure(!showFailure)}>
          {level === "suggested" ? "I tried, it didn't work" : "This didn't work"}
        </button>}
      </div>
      {showFailure && <UnsuccessfulForm attempt={attempt} apply={apply} onDone={(message) => { setFeedback(message); setShowFailure(false); }} />}

      {next === "verified" && (
        <div className="mt-4 rounded-lg border-2 border-dashed border-violet-300 bg-violet-50 p-3">
          <p className="font-semibold text-violet-900">Demo only: simulate an authorized source</p>
          <p className="mt-1 text-slate-700">
            In a real deployment, a clinic or health plan would confirm this visit. This button stands in for that confirmation so the full workflow can be shown. It never confirms real care.
          </p>
          <button type="button" className="mt-2 min-h-11 rounded-lg border border-violet-700 bg-surface px-3 py-2 text-sm font-semibold text-violet-900 hover:bg-violet-100"
            onClick={() => {
              const result = apply((current) => simulateVerification(current, attempt.id, Date.now()));
              setFeedback(result === "saved" ? "Simulated confirmation recorded. It is labeled as simulated." : "Could not save. Try again.");
            }}>
            Simulate clinic confirmation
          </button>
        </div>
      )}
      {level === "verified" && <p className="mt-3 font-medium text-navy">This connection is complete in the demo. The confirmation is simulated.</p>}
      <p role="status" className="mt-2 text-slate-700">{feedback}</p>
    </div>
  );
}

function SuggestionCard({ suggestion, onAdd, disabled }: { suggestion: PathwaySuggestion; onAdd: () => void; disabled: boolean }) {
  usePlaceDetailsVersion();
  if (suggestion.kind === "switch-need") {
    return (
      <li className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
        <p className="font-semibold text-navy">Different pathway: a pharmacy</p>
        <p className="mt-1 text-slate-700">
          While you keep looking for a clinic, a pharmacy can check whether a prescription is on file and help you reach the prescriber.
        </p>
        <button type="button" className={`mt-2 ${secondaryButton}`} onClick={onAdd}>Show pharmacy options</button>
      </li>
    );
  }
  const provider: ProviderRef = suggestion.kind === "google"
    ? { source: "google", placeId: suggestion.placeId } : { source: "directory", directoryId: suggestion.directoryId };
  return (
    <li className="rounded-xl border border-slate-200 bg-surface p-4 text-sm">
      <p className="text-xs font-semibold text-teal-900">{suggestion.kind === "google" ? "Nearby listing" : "Official directory"} · {needLabels[suggestion.need]}</p>
      <div className="mt-1"><ProviderName provider={provider} withDetails /></div>
      <button type="button" className={`mt-2 ${primaryButton}`} disabled={disabled} onClick={onAdd}>Try this one</button>
    </li>
  );
}

function NextPathways({ navigation, apply, hasOpenMedicationConcerns }: {
  navigation: CareNavigation; apply: Apply; hasOpenMedicationConcerns: boolean;
}) {
  usePlaceDetailsVersion();
  const [need, setNeed] = useState<CareNeed>("clinic");
  const latest = getLatestSearch();
  const googlePlaceIds = latest?.need === need ? latest.placeIds : [];
  const suggestions = getNextPathways(navigation, { need, googlePlaceIds, hasOpenMedicationConcerns }).slice(0, 4);
  const lastFailure = navigation.attempts.findLast(isUnsuccessful);

  return (
    <div className="space-y-3">
      {lastFailure && (
        <p className="rounded-lg border border-slate-200 bg-canvas p-3 text-sm text-slate-700">
          <span className="font-semibold text-navy">Your route continues.</span> The last attempt didn&apos;t work ({unsuccessfulReasons[getUnsuccessfulEvent(lastFailure)!.reason].toLowerCase()}). It is saved in your history below.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-navy">{lastFailure ? "Another possible pathway" : "Where to start"}</h3>
        <div role="group" aria-label="Type of care" className="flex gap-1">
          {(["clinic", "pharmacy"] as const).map((option) => (
            <button key={option} type="button" aria-pressed={need === option} onClick={() => setNeed(option)}
              className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${need === option ? "bg-navy text-ink" : "border border-slate-300 bg-surface text-navy"}`}>
              {needLabels[option]}
            </button>
          ))}
        </div>
      </div>
      {suggestions.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {suggestions.map((suggestion) => (
            <SuggestionCard key={suggestion.kind === "google" ? suggestion.placeId : suggestion.kind === "directory" ? suggestion.directoryId : "switch"}
              suggestion={suggestion} disabled={false} onAdd={() => {
                if (suggestion.kind === "switch-need") return setNeed(suggestion.need);
                const provider: ProviderRef = suggestion.kind === "google"
                  ? { source: "google", placeId: suggestion.placeId } : { source: "directory", directoryId: suggestion.directoryId };
                apply((current) => suggestProvider(current, newId(), suggestion.need, provider, Date.now()));
              }} />
          ))}
        </ul>
      ) : <p className="text-sm text-slate-700">You have tried every listed option for this type of care. Search again in Find Resources below, or ask 211 for help.</p>}
      {!googlePlaceIds.length && (
        <p className="text-sm text-slate-700">
          <a href="#find-resources" className="font-semibold text-teal-800 underline">Search nearby {need === "pharmacy" ? "pharmacies" : "clinics"}</a> to add live listings here.
        </p>
      )}
    </div>
  );
}

function MedicationConcerns({ concerns, navigation, apply }: { concerns: MedicationConcern[]; navigation: CareNavigation; apply: Apply }) {
  const visitReported = hasReportedVisit(navigation);
  const open = concerns.filter(({ id }) => getConcernStatus(navigation, id) === "open");
  if (!concerns.length) {
    return <p className="text-sm text-slate-700">No medication concerns are open. Compare your records or check your supply in MedSafe to add them.</p>;
  }
  return (
    <div className={`rounded-xl border p-4 text-sm ${open.some(({ urgency }) => urgency.level === "urgent") ? "border-rose-300 bg-rose-50" : "border-amber-300 bg-amber-50"}`}>
      <p className="font-bold text-navy">
        {open.length ? `${open.length} medication concern${open.length === 1 ? " is" : "s are"} still open` : "All medication concerns reported as discussed"}
      </p>
      <p className="mt-1 text-slate-700">
        {visitReported ? "After your visit, mark each concern you discussed. Marks are reported by you."
          : "These stay open through every attempt until a visit is reported and you mark them discussed."}
      </p>
      <ul className="mt-3 space-y-2">
        {concerns.map((concern) => {
          const status = getConcernStatus(navigation, concern.id);
          return (
            <li key={concern.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-surface p-3">
              <div className="min-w-0">
                <p className="font-semibold wrap-anywhere text-navy">{concern.medicationName}</p>
                <p className="text-slate-700">{concern.detail}</p>
                {status === "open" ? <div className="mt-1"><UrgencyBadge urgency={concern.urgency} /></div>
                  : <p className="mt-1 text-xs font-semibold text-teal-900">Discussed at visit · Reported by patient</p>}
              </div>
              {visitReported && (
                <button type="button" className={secondaryButton}
                  onClick={() => apply((current) => setConcernStatus(current, concern.id, status === "open" ? "discussed" : "open"))}>
                  {status === "open" ? "Mark discussed" : "Reopen"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function History({ attempts }: { attempts: readonly CareAttempt[] }) {
  if (!attempts.length) return null;
  return (
    <details className="rounded-xl border border-slate-200 bg-surface p-4 text-sm" open={attempts.length > 1}>
      <summary className="min-h-11 cursor-pointer content-center font-bold text-navy">Route history ({attempts.length})</summary>
      <ol className="mt-2 space-y-2">
        {[...attempts].reverse().map((attempt) => {
          const failure = getUnsuccessfulEvent(attempt);
          const level = navigationLevels.find(({ level }) => level === currentLevel(attempt))!;
          return (
            <li key={attempt.id} className="flex flex-wrap items-start justify-between gap-2 border-t border-slate-100 pt-2">
              <div className="min-w-0"><ProviderName provider={attempt.provider} /></div>
              <p className={failure ? "font-medium text-rose-800" : "text-slate-700"}>
                {failure ? `Did not work: ${unsuccessfulReasons[failure.reason]}` : `${level.label} · ${level.basis}`}
                {" · "}{formatTime(attempt.events.at(-1)!.at)}
              </p>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

export function CareRouteWorkflow({ patient }: { patient?: Pick<Patient, "patientId" | "medications"> }) {
  const { navigation, apply } = useCareNavigation(patient?.patientId);
  const concerns = useMedicationConcerns(patient);
  useSavedPlaceDetails(navigation?.attempts.flatMap(({ provider }) => provider.source === "google" ? [provider.placeId] : []) ?? []);
  if (!navigation) return null;
  const active = getActiveAttempt(navigation);
  const openConcerns = concerns.some(({ id }) => getConcernStatus(navigation, id) === "open");

  return (
    <section id="care-route" aria-labelledby="care-route-heading" className="scroll-mt-4 space-y-4 rounded-2xl border border-slate-200 border-t-4 border-t-navy bg-surface p-5 shadow-sm sm:p-8">
      <div>
        <h2 id="care-route-heading" className="text-xl font-bold text-navy sm:text-2xl">My Care Route</h2>
        <p className="mt-2 text-sm text-slate-700">
          Track each step toward care. Steps you report are labeled &ldquo;Reported by patient.&rdquo; CareRoute does not confirm real appointments or care.
        </p>
      </div>
      <MedicationConcerns concerns={concerns} navigation={navigation} apply={apply} />
      {active ? <ActiveAttempt key={active.id} attempt={active} apply={apply} />
        : <NextPathways navigation={navigation} apply={apply} hasOpenMedicationConcerns={openConcerns} />}
      <History attempts={navigation.attempts} />
    </section>
  );
}
