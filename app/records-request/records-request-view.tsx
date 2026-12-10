"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { Patient } from "@/src/types/patient";
import { readHealthInformationSnapshot, saveHealthInformationSnapshot, subscribeToHealthInformationStorage, useDemoResetVersion } from "../components/use-health-information-storage";
import { buttonClass, cardClass, PageHeading, secondaryButtonClass } from "../records/record-ui";
import {
  buildRequestLetter, deliveryMethods, maxRequestText, readRecordsRequests, recordsRequestStorageKey, recordTypes, requestStatuses,
  type DeliveryMethod, type RecordsRequest, type RecordType, type RequestStatus,
} from "./records-request-data";
import { useToday } from "../records/use-today";

const fieldClass = "min-h-11 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base text-navy";
const shortDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

type Draft = Omit<RecordsRequest, "id" | "status" | "createdAt">;
const emptyDraft: Draft = { facility: "", recordTypes: ["release-summary", "medications", "problems", "allergies", "labs"], delivery: "mail" };

export function RecordsRequestView({ patient }: { patient: Patient }) {
  const key = recordsRequestStorageKey(patient.patientId);
  const raw = useSyncExternalStore(subscribeToHealthInformationStorage, () => readHealthInformationSnapshot(key), () => null);
  const resetVersion = useDemoResetVersion();
  const requests = useMemo(() => readRecordsRequests(raw, patient.patientId), [raw, patient.patientId]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [contact, setContact] = useState("");
  const [feedback, setFeedback] = useState("");
  const today = useToday();
  const letter = buildRequestLetter({ ...draft, facility: draft.facility || "[Facility or clinic name]" },
    { name: patient.name, dateOfBirth: dateOfBirth || undefined, contact: contact || undefined }, today);

  function saveRequests(next: RecordsRequest[], message: string) {
    const result = saveHealthInformationSnapshot(key, { version: 1, patientId: patient.patientId, requests: next }, raw, resetVersion);
    setFeedback(result === "saved" ? message : "Could not save in this browser.");
  }

  function updateRequest(id: string, change: Partial<RecordsRequest>) {
    saveRequests(requests.map((request) => request.id === id ? { ...request, ...change } : request), "Request updated.");
  }

  return (
    <div className="space-y-6">
      <PageHeading title="Medical Records Request">
        <p>
          You have a legal right to copies of your health records. Fill in the details below to create a request letter, then print it or
          copy it, and track it until your records arrive.
        </p>
      </PageHeading>

      <section className={cardClass}>
        <h2 className="text-xl font-bold text-navy">Create a request</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold text-navy">
            Facility, clinic, or hospital
            <input value={draft.facility} maxLength={maxRequestText} className={fieldClass} placeholder="For example: Facility Medical Unit"
              onChange={(event) => { const facility = event.currentTarget.value; setDraft((current) => ({ ...current, facility })); }} />
          </label>
          <label className="grid gap-1 text-sm font-semibold text-navy">
            Their address (optional)
            <input value={draft.facilityAddress ?? ""} maxLength={maxRequestText} className={fieldClass}
              onChange={(event) => { const facilityAddress = event.currentTarget.value; setDraft((current) => ({ ...current, facilityAddress: facilityAddress || undefined })); }} />
          </label>
          <label className="grid gap-1 text-sm font-semibold text-navy">
            Your date of birth (optional, not saved)
            <input type="date" value={dateOfBirth} className={fieldClass} onChange={(event) => setDateOfBirth(event.currentTarget.value)} />
          </label>
          <label className="grid gap-1 text-sm font-semibold text-navy">
            Your phone or email (optional, not saved)
            <input value={contact} maxLength={maxRequestText} className={fieldClass} onChange={(event) => setContact(event.currentTarget.value)} />
          </label>
        </div>

        <fieldset className="mt-5">
          <legend className="text-sm font-semibold text-navy">Records to request</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {Object.entries(recordTypes).map(([value, label]) => (
              <label key={value} className="flex min-h-11 items-center gap-3 rounded-lg border border-slate-200 bg-canvas px-3 text-sm text-navy">
                <input type="checkbox" className="size-5 accent-teal-800" checked={draft.recordTypes.includes(value as RecordType)}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    setDraft((current) => ({ ...current, recordTypes: checked ? [...current.recordTypes, value as RecordType] : current.recordTypes.filter((type) => type !== value) }));
                  }} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold text-navy">
            Records from (optional)
            <input type="date" value={draft.dateFrom ?? ""} className={fieldClass}
              onChange={(event) => { const dateFrom = event.currentTarget.value; setDraft((current) => ({ ...current, dateFrom: dateFrom || undefined })); }} />
          </label>
          <label className="grid gap-1 text-sm font-semibold text-navy">
            Records to (optional)
            <input type="date" value={draft.dateTo ?? ""} className={fieldClass}
              onChange={(event) => { const dateTo = event.currentTarget.value; setDraft((current) => ({ ...current, dateTo: dateTo || undefined })); }} />
          </label>
          <label className="grid gap-1 text-sm font-semibold text-navy">
            How to send them
            <select value={draft.delivery} className={fieldClass}
              onChange={(event) => { const delivery = event.currentTarget.value as DeliveryMethod; setDraft((current) => ({ ...current, delivery })); }}>
              {Object.entries(deliveryMethods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {draft.delivery !== "pickup" && (
            <label className="grid gap-1 text-sm font-semibold text-navy">
              {draft.delivery === "mail" ? "Mailing address" : draft.delivery === "email" ? "Email address" : "New provider's name and address"}
              <input value={draft.deliveryDetail ?? ""} maxLength={maxRequestText} className={fieldClass}
                onChange={(event) => { const deliveryDetail = event.currentTarget.value; setDraft((current) => ({ ...current, deliveryDetail: deliveryDetail || undefined })); }} />
            </label>
          )}
          <label className="grid gap-1 text-sm font-semibold text-navy md:col-span-2">
            Reason (optional)
            <input value={draft.purpose ?? ""} maxLength={maxRequestText} className={fieldClass} placeholder="For example: continuing care with a new primary care provider"
              onChange={(event) => { const purpose = event.currentTarget.value; setDraft((current) => ({ ...current, purpose: purpose || undefined })); }} />
          </label>
        </div>
      </section>

      <section className={`${cardClass} print-sheet`}>
        <div className="flex flex-wrap items-center justify-between gap-3" data-print-hide>
          <h2 className="text-xl font-bold text-navy">Your letter</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryButtonClass} onClick={async () => {
              try {
                await navigator.clipboard.writeText(letter);
                setFeedback("Letter copied.");
              } catch {
                setFeedback("Could not copy. Select the letter text and copy it instead.");
              }
            }}>Copy letter</button>
            <button type="button" className={secondaryButtonClass} onClick={() => window.print()}>Print letter</button>
            <button type="button" className={buttonClass} disabled={!draft.facility.trim()} onClick={() => {
              saveRequests([{ ...draft, facility: draft.facility.trim(), id: "request-" + Date.now(), status: "drafted", createdAt: Date.now() }, ...requests],
                "Request saved to your tracker below.");
            }}>Save to tracker</button>
          </div>
        </div>
        <pre className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-canvas p-4 font-sans text-sm leading-relaxed whitespace-pre-wrap text-navy">{letter}</pre>
        <p role="status" className="mt-2 text-sm font-semibold text-navy" data-print-hide>{feedback}</p>
        <p className="mt-1 text-xs text-slate-600" data-print-hide>This letter is a template, not legal advice. Some facilities require their own form; ask their records office.</p>
      </section>

      <section className={cardClass}>
        <h2 className="text-xl font-bold text-navy">Request tracker</h2>
        {requests.length === 0 ? <p className="mt-2 text-sm text-slate-700">No saved requests yet.</p> : (
          <ul className="mt-4 grid gap-3">
            {requests.map((request) => (
              <li key={request.id} className="rounded-xl border border-slate-200 bg-canvas p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold wrap-anywhere text-navy">{request.facility}</p>
                    <p className="text-xs text-slate-600">
                      Created {shortDate.format(request.createdAt)} · {request.recordTypes.length || "All"} record types · {deliveryMethods[request.delivery]}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="grid gap-1 text-xs font-semibold text-navy">
                      Status
                      <select value={request.status} className="min-h-11 rounded-lg border border-slate-300 bg-surface px-3 text-sm"
                        onChange={(event) => {
                          const status = event.currentTarget.value as RequestStatus;
                          updateRequest(request.id, { status, ...(status === "sent" && !request.sentOn && { sentOn: new Date().toISOString().slice(0, 10) }) });
                        }}>
                        {Object.entries(requestStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </label>
                    <label className="grid gap-1 text-xs font-semibold text-navy">
                      Sent on
                      <input type="date" value={request.sentOn ?? ""} className="min-h-11 rounded-lg border border-slate-300 bg-surface px-2 text-sm"
                        onChange={(event) => updateRequest(request.id, { sentOn: event.currentTarget.value || undefined })} />
                    </label>
                    <button type="button" className="min-h-11 text-sm font-semibold text-teal-800 underline"
                      onClick={() => saveRequests(requests.filter(({ id }) => id !== request.id), "Request removed.")}>Remove</button>
                  </div>
                </div>
                {request.status === "sent" && request.sentOn && (
                  <p className="mt-2 text-sm text-slate-700">
                    A response is due within 30 days, by {shortDate.format(Date.parse(request.sentOn) + 30 * 24 * 60 * 60 * 1000)}.
                    If you have not heard back by then, mark it &ldquo;Needs follow-up&rdquo; and call the records office.
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
