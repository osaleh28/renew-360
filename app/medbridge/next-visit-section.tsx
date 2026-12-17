"use client";

import Link from "next/link";
import { useState } from "react";
import { formatRecordDate } from "@/src/lib/record-analysis";
import type { Patient } from "@/src/types/patient";
import { hasNextVisit } from "../visit-prep/visit-prep-data";
import { useNextVisit } from "../visit-prep/use-next-visit";

/** Questions shown before "Show all"; printing always includes every question. */
const shownQuestions = 5;

const linkClass = "inline-flex min-h-11 items-center text-sm font-semibold text-teal-800 underline underline-offset-2";

/** The appointment and questions from Doctor Visit Prep, so the Passport is the one thing to bring. */
export function NextVisitSection({ patient }: { patient: Patient }) {
  const visit = useNextVisit(patient.patientId);
  const [showAll, setShowAll] = useState(false);
  const { appointment, questions } = visit;
  const details = [
    appointment.date && formatRecordDate(appointment.date),
    appointment.provider?.trim(),
    appointment.reason?.trim(),
  ].filter(Boolean);

  return (
    <section aria-labelledby="next-visit-heading" className="summary-section space-y-3 rounded-2xl border border-slate-200 bg-surface p-5 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="next-visit-heading" className="text-2xl font-bold text-navy">My Next Visit</h2>
        <Link href="/doctor-visit-prep" data-summary-screen-only className={linkClass}>
          {hasNextVisit(visit) ? "Edit in Doctor Visit Prep" : "Prepare in Doctor Visit Prep"}
        </Link>
      </div>

      {!hasNextVisit(visit) ? (
        <p className="text-sm text-slate-700">
          No visit planned yet. In Doctor Visit Prep, add your appointment and choose the questions to ask. They will appear here,
          so your Health Passport is the one thing to bring.
        </p>
      ) : (
        <>
          <p className="text-navy">
            {details.length ? <span className="font-semibold">{details.join(" · ")}</span> : <span className="text-slate-700">No appointment details yet.</span>}
          </p>
          {questions.length ? (
            <>
              <h3 className="font-semibold text-navy">Questions I want to ask ({questions.length})</h3>
              <ol className="list-decimal space-y-2 ps-5 text-sm">
                {questions.map((question, index) => (
                  <li key={question.id} className={`summary-item ps-1 ${!showAll && index >= shownQuestions ? "hidden print:list-item" : ""}`}>
                    <p className="font-medium text-navy">{question.text}</p>
                    <p className="text-xs text-slate-600">{question.source === "you" ? "My own question" : `About: ${question.topic}`}</p>
                    {question.answer && <p className="mt-1 rounded-md bg-teal-50 px-2 py-1 text-teal-950"><span className="font-semibold">Answer:</span> {question.answer}</p>}
                  </li>
                ))}
              </ol>
              {questions.length > shownQuestions && (
                <button type="button" data-summary-screen-only onClick={() => setShowAll(!showAll)}
                  className="min-h-11 text-sm font-semibold text-teal-800 underline underline-offset-2">
                  {showAll ? "Show fewer" : `Show all ${questions.length} questions`}
                </button>
              )}
            </>
          ) : <p className="text-sm text-slate-700">No questions chosen yet.</p>}
        </>
      )}
    </section>
  );
}
