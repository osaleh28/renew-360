"use client";

import { useState, useSyncExternalStore } from "react";
import type { Patient } from "../../src/types/patient";
import {
  readHealthInformationSnapshot, subscribeToHealthInformationStorage, useHealthInformationStorage,
} from "../components/use-health-information-storage.ts";
import {
  appointmentPreparationKey, handoffChecklistKey, handoffTasks, isAppointmentDate, providerMaxLength, questionsMaxLength,
  readAppointmentPreparation, readHealthSummary, readHandoffProgress, updateHandoffProgress,
  type AppointmentPreparation, type HealthSummaryData, type HandoffTaskId,
} from "./medbridge-data.ts";
import { HealthInformationSummary } from "./health-information-summary.tsx";
import { PassportRecords } from "./passport-records.tsx";

const sectionClass = "space-y-3 rounded-2xl border border-slate-200 bg-surface p-5 sm:p-8";
const linkClass = "inline-flex min-h-11 items-center rounded-sm py-2 text-sm font-semibold text-teal-800 underline underline-offset-2";
const fieldClass = "mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base text-navy";

export function HandoffChecklist({ completed, onToggle }: {
  completed: readonly HandoffTaskId[];
  onToggle?: (task: HandoffTaskId, checked: boolean) => void;
}) {
  return (
    <>
      <p role="status" className="text-sm font-semibold text-teal-900">{completed.length} of {handoffTasks.length} completed</p>
      <ul className="space-y-2">
        {handoffTasks.map(({ id, label, href, link }) => (
          <li key={id} className="min-w-0 rounded-lg border border-slate-200 bg-canvas px-3.5 py-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-navy">
              <input
                type="checkbox"
                checked={completed.includes(id)}
                onChange={(event) => onToggle?.(id, event.currentTarget.checked)}
                className="size-5 shrink-0 accent-teal-800"
              />
              {label}
            </label>
            <a href={href} className={`ms-8 ${linkClass}`}>{link}</a>
          </li>
        ))}
      </ul>
    </>
  );
}

function SavedHandoffChecklist({ patientId }: { patientId: string }) {
  const { snapshot, save } = useHealthInformationStorage(handoffChecklistKey(patientId));
  const [error, setError] = useState<string>();
  const completed = readHandoffProgress(snapshot);
  return (
    <section aria-labelledby="medbridge-checklist" className={`summary-section ${sectionClass}`}>
      <h3 id="medbridge-checklist" className="text-lg font-bold text-navy">Your preparation checklist</h3>
      <div data-summary-screen-only className="space-y-2">
        <HandoffChecklist completed={completed} onToggle={(task, checked) => {
          const result = save(updateHandoffProgress(snapshot, task, checked), snapshot);
          setError(result === "changed" ? "The checklist changed in another tab. Review it and try again."
            : result === "unavailable" ? "Could not save checklist progress in this browser." : undefined);
        }} />
        {error && <p role="alert" className="text-sm text-navy">{error}</p>}
      </div>
      <p data-summary-print-only className="hidden text-sm text-slate-700">
        {completed.length} of {handoffTasks.length} preparation tasks reported complete.
      </p>
    </section>
  );
}

const appointmentDateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

export function AppointmentNotesForPrint({ saved }: { saved: AppointmentPreparation }) {
  if (!saved.date && !saved.provider.trim() && !saved.questions.trim()) return null;
  return (
    <div className="hidden text-sm text-slate-700" data-summary-print-only>
      <h3 className="font-semibold text-navy">Saved appointment notes</h3>
      {(saved.date || saved.provider.trim()) && <dl className="mt-1 grid gap-1 sm:grid-cols-2">
        {saved.date && <div><dt className="font-semibold">Date you entered</dt>
          <dd><time dateTime={saved.date}>{appointmentDateFormat.format(new Date(saved.date + "T00:00:00Z"))}</time></dd></div>}
        {saved.provider.trim() && <div><dt className="font-semibold">Clinic or provider you entered</dt>
          <dd className="wrap-anywhere">{saved.provider}</dd></div>}
      </dl>}
      {saved.questions.trim() && <div className="mt-1">
        <h4 className="font-semibold text-navy">Questions and preparation notes</h4>
        <p className="wrap-anywhere whitespace-pre-wrap">{saved.questions}</p>
      </div>}
      <p>These notes do not book or confirm an appointment.</p>
    </div>
  );
}

function AppointmentPrep({ patientId, suggestions }: { patientId: string; suggestions: readonly string[] }) {
  const { snapshot, save } = useHealthInformationStorage(appointmentPreparationKey(patientId));
  const saved = readAppointmentPreparation(snapshot);
  const [draft, setDraft] = useState<{ fields: AppointmentPreparation; expectedSnapshot: string | null }>();
  const [message, setMessage] = useState<string>();
  const fields = draft?.fields ?? saved;

  function change(field: keyof AppointmentPreparation, value: string) {
    setDraft((previous) => ({
      fields: { ...(previous?.fields ?? saved), [field]: value },
      expectedSnapshot: previous ? previous.expectedSnapshot : snapshot,
    }));
    setMessage(undefined);
  }

  return (
    <div className={`summary-section ${sectionClass}`} data-summary-screen-only={!(saved.date || saved.provider.trim() || saved.questions.trim() || suggestions.length) || undefined}>
      <p data-summary-screen-only className="text-sm text-slate-700">Add details if you know them. These notes are for your preparation. They do not book or confirm an appointment.</p>
      <AppointmentNotesForPrint saved={saved} />
      {suggestions.length > 0 && (
        <div className="summary-questions rounded-lg border border-slate-200 bg-canvas p-3.5 text-sm text-slate-700">
          <h3 className="font-semibold text-navy">Questions to consider</h3>
          <ul className="mt-1 list-disc space-y-1 ps-5">
            {suggestions.map((suggestion) => <li key={suggestion}>{suggestion}</li>)}
          </ul>
        </div>
      )}
      <form data-summary-screen-only className="space-y-3" autoComplete="off" onSubmit={(event) => {
        event.preventDefault();
        if (!draft) return;
        if (!isAppointmentDate(fields.date)) {
          setMessage("Enter a valid date or leave the date blank.");
          return;
        }
        const result = save({
          date: fields.date,
          provider: fields.provider.trim().slice(0, providerMaxLength),
          questions: fields.questions.trim().slice(0, questionsMaxLength),
        }, draft.expectedSnapshot);
        if (result === "saved") setDraft(undefined);
        setMessage(result === "saved" ? "Preparation notes saved in this browser."
          : result === "changed" ? "Notes changed in another tab. Use Discard changes to load the saved version."
            : "Could not save your notes in this browser.");
      }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block min-w-0 text-sm font-semibold text-navy">
            Appointment date (optional)
            <input type="date" className={fieldClass} value={fields.date} onChange={(event) => change("date", event.currentTarget.value)} />
          </label>
          <label className="block min-w-0 text-sm font-semibold text-navy">
            Clinic or provider name (optional)
            <input type="text" className={fieldClass} maxLength={providerMaxLength} value={fields.provider} onChange={(event) => change("provider", event.currentTarget.value)} />
          </label>
        </div>
        <label className="block text-sm font-semibold text-navy">
          Questions and preparation notes (optional)
          <textarea rows={4} className={fieldClass} maxLength={questionsMaxLength} value={fields.questions} onChange={(event) => change("questions", event.currentTarget.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={!draft} className="min-h-11 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-ink enabled:hover:bg-teal-900 disabled:opacity-60">
            Save preparation notes
          </button>
          {draft && (
            <button type="button" className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-navy hover:bg-slate-50" onClick={() => {
              setDraft(undefined);
              setMessage(undefined);
            }}>Discard changes</button>
          )}
        </div>
        <p role="status" className="text-sm text-slate-700">{message}</p>
      </form>
    </div>
  );
}

export function MedBridgeWorkflow({ patient }: { patient?: Patient }) {
  const snapshot = useSyncExternalStore(
    subscribeToHealthInformationStorage,
    () => patient ? JSON.stringify(readHealthSummary(patient, readHealthInformationSnapshot)) : null,
    () => null,
  );
  const data = snapshot ? JSON.parse(snapshot) as HealthSummaryData : undefined;
  return (
    <article className="health-summary max-w-4xl space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">My Health Passport</h1>
          {patient && <a data-summary-screen-only href="#print-health-summary" className={linkClass}>Go to print options</a>}
        </div>
        <p className="text-sm text-slate-700">Reported information and document findings require human verification.</p>
        <p data-summary-screen-only className="text-sm text-slate-700">Your checklist and appointment notes stay in this browser.</p>
        <p data-summary-print-only className="hidden text-sm">Review this summary with a healthcare professional. Keep this copy private and share it only if you choose.</p>
      </header>
      {patient ? (
        <>
          <PassportRecords patient={patient} data={data} />
          <section aria-labelledby="health-information-heading" className="space-y-3">
            <h2 id="health-information-heading" className="text-2xl font-bold text-navy">My Health Information</h2>
            <p className="text-sm text-slate-700">What you entered yourself. It is patient-reported and has not been checked against your records.</p>
            {data ? <HealthInformationSummary data={data} /> :
              <p role="status" className="text-sm text-slate-700">Loading saved health information from this browser…</p>}
          </section>
          <section id="medbridge-appointment" aria-labelledby="medbridge-appointment-heading" className="space-y-3 scroll-mt-4">
            <h2 id="medbridge-appointment-heading" className="text-2xl font-bold text-navy">Prepare for My Appointment</h2>
            <SavedHandoffChecklist patientId={patient.patientId} />
            <AppointmentPrep patientId={patient.patientId} suggestions={data?.suggestedQuestions ?? []} />
          </section>
          <section id="print-health-summary" data-summary-screen-only aria-labelledby="print-health-summary-heading"
            className={`scroll-mt-4 border-t-4 border-t-teal-600 ${sectionClass}`}>
            <h2 id="print-health-summary-heading" className="text-2xl font-bold text-navy">Print My Health Summary</h2>
            <p className="text-sm text-slate-700">The printout includes your health information and saved appointment notes. Save any edits you want to include first.</p>
            <button type="button" disabled={!data} onClick={() => window.print()}
              className="min-h-11 rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-ink enabled:hover:bg-teal-900 disabled:opacity-60">
              Print / Save as PDF
            </button>
          </section>
        </>
      ) : <p className="text-sm text-slate-700">No patient profile is available.</p>}
    </article>
  );
}
