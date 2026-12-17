"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { formatRecordDate } from "@/src/lib/record-analysis";
import type { Patient } from "@/src/types/patient";
import { readHealthInformationSnapshot, saveHealthInformationSnapshot, subscribeToHealthInformationStorage, useDemoResetVersion } from "../components/use-health-information-storage";
import { PriorityBadge } from "../handoff-intelligence/reconciliation-panel";
import { buttonClass, cardClass, PageHeading, RecordsEmptyState, secondaryButtonClass } from "../records/record-ui";
import { useDiscrepancyReviews, useRecordAnalysis } from "../records/use-record-library";
import { buildVisitQuestions, maxVisitText, readVisitPreparation, visitPrepStorageKey, type VisitPreparation } from "./visit-prep-data";
import { useToday } from "../records/use-today";
import { usePatientProfile } from "../components/use-patient-profile";

const fieldClass = "min-h-11 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base text-navy";

export function VisitPrepView({ patient }: { patient: Patient }) {
  const analysis = useRecordAnalysis(patient.patientId);
  const { reviews } = useDiscrepancyReviews(patient.patientId);
  const key = visitPrepStorageKey(patient.patientId);
  const raw = useSyncExternalStore(subscribeToHealthInformationStorage, () => readHealthInformationSnapshot(key), () => null);
  const resetVersion = useDemoResetVersion();
  const preparation = useMemo(() => readVisitPreparation(raw, patient.patientId), [raw, patient.patientId]);
  const questions = useMemo(() => buildVisitQuestions(analysis, reviews, preparation), [analysis, reviews, preparation]);
  const [newQuestion, setNewQuestion] = useState("");
  const [error, setError] = useState("");
  const today = useToday();
  const { profile } = usePatientProfile(patient.patientId);

  function save(change: (current: VisitPreparation) => VisitPreparation) {
    const result = saveHealthInformationSnapshot(key, change(preparation), raw, resetVersion);
    setError(result === "saved" ? "" : "Could not save this change in this browser.");
  }

  if (!analysis && !preparation.custom.length) {
    return (
      <div className="space-y-6">
        <PageHeading title="Doctor Visit Prep" />
        <RecordsEmptyState what="questions to bring to your next appointment" />
      </div>
    );
  }

  const bringing = questions.filter(({ id }) => !preparation.skipped.includes(id));
  const { appointment } = preparation;

  return (
    <div className="space-y-6">
      <PageHeading title="Doctor Visit Prep">
        <p>
          Questions for your next appointment, built from what your records disagree on and what they leave out. Choose the ones to
          bring, add your own, and write down the answers you get.
        </p>
        <p className="mt-2 rounded-xl border border-teal-700 bg-teal-50 px-4 py-3 text-teal-950" data-print-hide>
          Your appointment and the questions you choose are added to your{" "}
          <Link href="/health-passport#next-visit-heading" className="font-semibold underline underline-offset-2">Health Passport</Link>{" "}
          automatically, so you can bring one document.
        </p>
      </PageHeading>

      <section className={`${cardClass} print-sheet`}>
        <div data-print-only className="hidden">
          <h1 className="text-2xl font-bold">Appointment preparation{profile.name ? ` · ${profile.name}` : ""}</h1>
          <p className="text-sm">Prepared with RENEW 360{today ? ` on ${formatRecordDate(today)}` : ""}. Questions are based on documents I uploaded and need professional review.</p>
        </div>

        <h2 className="text-xl font-bold text-navy" data-print-hide>My appointment</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="grid gap-1 text-sm font-semibold text-navy">
            Date
            <input type="date" value={appointment.date ?? ""} className={fieldClass}
              onChange={(event) => { const date = event.currentTarget.value; save((current) => ({ ...current, appointment: { ...current.appointment, date: date || undefined } })); }} />
          </label>
          <label className="grid gap-1 text-sm font-semibold text-navy">
            Provider or clinic
            <input value={appointment.provider ?? ""} maxLength={maxVisitText} className={fieldClass} placeholder="For example: Dr. Ortiz, Eastside Clinic"
              onChange={(event) => { const provider = event.currentTarget.value; save((current) => ({ ...current, appointment: { ...current.appointment, provider } })); }} />
          </label>
          <label className="grid gap-1 text-sm font-semibold text-navy">
            Reason for visit
            <input value={appointment.reason ?? ""} maxLength={maxVisitText} className={fieldClass} placeholder="For example: new patient visit"
              onChange={(event) => { const reason = event.currentTarget.value; save((current) => ({ ...current, appointment: { ...current.appointment, reason } })); }} />
          </label>
        </div>

        {analysis && (
          <div className="mt-6">
            <h2 className="text-lg font-bold text-navy">What to bring up</h2>
            <p className="text-sm text-slate-700">
              Current medications in my most recent record: {analysis.profile.medications.filter(({ status }) => status === "in-latest").map(({ label, detail }) => `${label} ${detail ?? ""}`.trim()).join(", ") || "none listed"}.
              {" "}Allergies: {analysis.profile.allergies.map(({ label }) => label).join(", ") || "none documented"}.
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-navy">Questions ({bringing.length} of {questions.length} selected)</h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2" data-print-hide>
            <Link href="/health-passport#next-visit-heading" className="text-sm font-semibold text-teal-800 underline underline-offset-2">See it in my Health Passport</Link>
            <button type="button" className={buttonClass} onClick={() => window.print()}>Print preparation summary</button>
          </div>
        </div>
        <ol className="mt-3 grid gap-3">
          {questions.map((question) => {
            const skipped = preparation.skipped.includes(question.id);
            return (
              <li key={question.id} className={`rounded-xl border border-slate-200 bg-canvas p-3 ${skipped ? "opacity-60" : ""}`} {...(skipped && { "data-print-hide": true })}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <label className="flex min-w-0 flex-1 gap-3">
                    <input type="checkbox" checked={!skipped} data-print-hide className="mt-1 size-5 shrink-0 accent-teal-800"
                      onChange={(event) => {
                        const include = event.currentTarget.checked;
                        save((current) => ({ ...current, skipped: include ? current.skipped.filter((id) => id !== question.id) : [...current.skipped, question.id] }));
                      }} />
                    <span className="min-w-0">
                      <span className="block font-semibold text-navy">{question.text}</span>
                      <span className="block text-xs text-slate-600">
                        {question.source === "you" ? "Your question" : `About: ${question.topic}`}
                      </span>
                    </span>
                  </label>
                  <div className="flex items-center gap-2" data-print-hide>
                    <PriorityBadge priority={question.priority} />
                    {question.source === "you" && (
                      <button type="button" className="text-sm font-semibold text-teal-800 underline"
                        onClick={() => save((current) => ({ ...current, custom: current.custom.filter(({ id }) => id !== question.id) }))}>
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                {!skipped && (
                  <label className="mt-2 grid gap-1 text-sm font-semibold text-navy">
                    Answer I received
                    <textarea value={preparation.answers[question.id] ?? ""} maxLength={maxVisitText} rows={2}
                      className="rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base font-normal text-navy"
                      onChange={(event) => {
                        const answer = event.currentTarget.value;
                        save((current) => ({ ...current, answers: { ...current.answers, [question.id]: answer } }));
                      }} />
                  </label>
                )}
              </li>
            );
          })}
        </ol>

        <form className="mt-4 flex flex-wrap gap-2" data-print-hide onSubmit={(event) => {
          event.preventDefault();
          const text = newQuestion.trim();
          if (!text) return;
          save((current) => ({ ...current, custom: [...current.custom, { id: "custom-" + Date.now(), text: text.slice(0, maxVisitText) }] }));
          setNewQuestion("");
        }}>
          <label className="sr-only" htmlFor="new-question">Add your own question</label>
          <input id="new-question" value={newQuestion} maxLength={maxVisitText} onChange={(event) => setNewQuestion(event.currentTarget.value)}
            placeholder="Add your own question" className={`${fieldClass} min-w-0 flex-1 basis-64`} />
          <button type="submit" className={secondaryButtonClass}>Add question</button>
        </form>
        {error && <p role="alert" className="mt-2 text-sm text-slate-700" data-print-hide>{error}</p>}
        <p className="mt-4 text-xs text-slate-600">
          These questions come from the documents you uploaded. They are not medical advice. Your healthcare professional decides what is correct.
        </p>
      </section>
    </div>
  );
}
