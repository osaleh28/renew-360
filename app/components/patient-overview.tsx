"use client";

import { useId, useState } from "react";
import { maxProfileNameLength } from "./profile-storage";
import { usePatientProfile } from "./use-patient-profile";

const fieldClass = "mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-surface px-3 text-base text-navy";

export function PatientOverview({ patient, variant = "dashboard" }: {
  patient: { patientId: string };
  variant?: "dashboard" | "profile";
}) {
  const { profile, age, save } = usePatientProfile(patient.patientId);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(profile);
  const [message, setMessage] = useState("");
  const nameId = useId();
  const birthId = useId();
  const Heading = variant === "profile" ? "h1" : "h3";

  function start() {
    setDraft(profile);
    setMessage("");
    setEditing(true);
  }

  return (
    <article className="rounded-2xl border border-slate-200 border-t-4 border-t-teal-600 bg-surface p-5 shadow-sm sm:p-8">
      {editing ? (
        <form className="grid max-w-xl gap-3" onSubmit={(event) => {
          event.preventDefault();
          const result = save({ name: draft.name.trim().slice(0, maxProfileNameLength), ...(draft.dateOfBirth && { dateOfBirth: draft.dateOfBirth }) });
          if (result === "saved") setEditing(false);
          setMessage(result === "saved" ? "Saved in this browser." : "Could not save in this browser.");
        }}>
          <div>
            <label htmlFor={nameId} className="text-sm font-semibold text-navy">Your name</label>
            <input id={nameId} value={draft.name} maxLength={maxProfileNameLength} autoComplete="name"
              onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })} className={fieldClass} />
          </div>
          <div>
            <label htmlFor={birthId} className="text-sm font-semibold text-navy">Date of birth (optional)</label>
            <input id={birthId} type="date" value={draft.dateOfBirth ?? ""} autoComplete="bday"
              onChange={(event) => setDraft({ ...draft, dateOfBirth: event.currentTarget.value || undefined })} className={fieldClass} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="min-h-11 rounded-lg bg-teal-800 px-4 text-sm font-semibold text-ink hover:bg-teal-900">Save</button>
            <button type="button" onClick={() => setEditing(false)} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-navy">Cancel</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0">
            <Heading className="text-2xl font-bold tracking-tight wrap-anywhere text-navy sm:text-3xl">
              {profile.name || "My profile"}
            </Heading>
            <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
              <div>
                <dt className="text-sm font-medium text-slate-600">Age</dt>
                <dd className="mt-0.5 font-semibold text-navy">{age ?? "Not added"}</dd>
              </div>
            </dl>
            {!profile.name && <p className="mt-3 text-sm text-slate-700">Add your name so it appears on your Health Passport and visit questions. It stays in this browser.</p>}
          </div>
          <button type="button" onClick={start}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-teal-700 px-4 py-2 text-sm font-semibold text-teal-900 transition-colors hover:bg-teal-50 sm:w-auto">
            {profile.name ? "Edit profile" : "Add your name"}
          </button>
        </div>
      )}
      <p role="status" className="mt-2 text-sm text-slate-700">{message}</p>
    </article>
  );
}
