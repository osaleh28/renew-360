"use client";

import { useId, useState } from "react";
import { cleanName, fullName, isCalendarDate, localToday, maxNameLength, withAccountProfile } from "../auth/accounts";
import { saveAccounts, useAuth } from "../auth/use-auth";
import { maxInsuranceLength, maxProfileNameLength, nameParts } from "./profile-storage";
import { usePatientProfile } from "./use-patient-profile";

/** "1985-03-04" as "March 4, 1985", read as a calendar date so time zones cannot shift the day. */
function formatBirthDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
}

const fieldClass = "mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-surface px-3 text-base text-navy";

export function PatientOverview({ patient, variant = "dashboard" }: {
  patient: { patientId: string };
  variant?: "dashboard" | "profile";
}) {
  const { profile, age, save } = usePatientProfile(patient.patientId);
  const auth = useAuth();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ firstName: "", lastName: "", dateOfBirth: "", insurance: "" });
  const [birthError, setBirthError] = useState("");
  const [message, setMessage] = useState("");
  const firstId = useId();
  const lastId = useId();
  const birthId = useId();
  const insuranceId = useId();
  const Heading = variant === "profile" ? "h1" : "h3";

  function start() {
    setDraft({ ...nameParts(profile), dateOfBirth: profile.dateOfBirth ?? "", insurance: profile.insurance ?? "" });
    setBirthError("");
    setMessage("");
    setEditing(true);
  }

  return (
    <article className="rounded-2xl border border-slate-200 border-t-4 border-t-teal-600 bg-surface p-5 shadow-sm sm:p-8">
      {editing ? (
        <form noValidate className="grid max-w-xl gap-3" onSubmit={(event) => {
          event.preventDefault();
          const { dateOfBirth } = draft;
          const problem = !dateOfBirth ? "" : !isCalendarDate(dateOfBirth) || dateOfBirth < "1900-01-01" ? "Enter a real date of birth."
            : dateOfBirth > localToday() ? "Your date of birth cannot be in the future." : "";
          setBirthError(problem);
          if (problem) {
            document.getElementById(birthId)?.focus();
            return;
          }
          const firstName = cleanName(draft.firstName);
          const lastName = cleanName(draft.lastName);
          const next = { firstName, lastName, ...(dateOfBirth && { dateOfBirth }) };
          const insurance = draft.insurance.trim().slice(0, maxInsuranceLength);
          const account = auth.status === "signed-in" ? auth.account : undefined;
          const result = save({
            name: fullName(next).slice(0, maxProfileNameLength),
            ...(firstName && { firstName }), ...(lastName && { lastName }), ...(dateOfBirth && { dateOfBirth }),
            ...(insurance && { insurance }),
            ...(account && { accountId: account.id }),
          });
          if (result === "saved") {
            setEditing(false);
            // Keep the account in step, so signing in again shows the same details.
            if (account) {
              try {
                saveAccounts(withAccountProfile(auth.accounts, account.id, next));
              } catch {
                // The profile is saved; the account keeps its earlier details.
              }
            }
          }
          setMessage(result === "saved" ? "Saved in this browser." : "Could not save in this browser.");
        }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={firstId} className="text-sm font-semibold text-navy">First name</label>
              <input id={firstId} value={draft.firstName} maxLength={maxNameLength} autoComplete="given-name"
                onChange={(event) => setDraft({ ...draft, firstName: event.currentTarget.value })} className={fieldClass} />
            </div>
            <div>
              <label htmlFor={lastId} className="text-sm font-semibold text-navy">Last name</label>
              <input id={lastId} value={draft.lastName} maxLength={maxNameLength} autoComplete="family-name"
                onChange={(event) => setDraft({ ...draft, lastName: event.currentTarget.value })} className={fieldClass} />
            </div>
          </div>
          <div>
            <label htmlFor={birthId} className="text-sm font-semibold text-navy">Date of birth</label>
            <input id={birthId} type="date" min="1900-01-01" value={draft.dateOfBirth} autoComplete="bday"
              aria-invalid={birthError ? true : undefined} aria-describedby={birthError ? `${birthId}-error` : undefined}
              onChange={(event) => {
                setDraft({ ...draft, dateOfBirth: event.currentTarget.value });
                setBirthError("");
              }} className={fieldClass} />
            {birthError && <p id={`${birthId}-error`} className="mt-1 text-sm font-semibold text-rose-800">{birthError}</p>}
          </div>
          <div>
            <label htmlFor={insuranceId} className="text-sm font-semibold text-navy">Insurance information</label>
            <input id={insuranceId} value={draft.insurance} maxLength={maxInsuranceLength}
              placeholder="For example: Medicaid, member ID 123456789"
              onChange={(event) => setDraft({ ...draft, insurance: event.currentTarget.value })} className={fieldClass} />
            <p className="mt-1 text-xs text-slate-600">Your plan name and member ID. It shows on your Health Passport.</p>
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
              <div>
                <dt className="text-sm font-medium text-slate-600">Date of birth</dt>
                <dd className="mt-0.5 font-semibold text-navy">{profile.dateOfBirth ? formatBirthDate(profile.dateOfBirth) : "Not added"}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-sm font-medium text-slate-600">Insurance</dt>
                <dd className="mt-0.5 font-semibold wrap-anywhere text-navy">{profile.insurance ?? "Not added"}</dd>
              </div>
            </dl>
            {!profile.name && <p className="mt-3 text-sm text-slate-700">Add your name so it appears on your Health Passport and visit questions. It stays in this browser.</p>}
            {profile.name && !profile.dateOfBirth && <p className="mt-3 text-sm text-slate-700">Add your date of birth with &ldquo;Edit profile&rdquo; to show your age. It stays in this browser.</p>}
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
