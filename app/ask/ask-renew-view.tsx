"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { askRenew, suggestedQuestions, type AskAnswer } from "@/src/lib/ask-renew";
import type { Patient } from "@/src/types/patient";
import { buttonClass, cardClass, linkClass, PageHeading, SourceExcerpts } from "../records/record-ui";
import { useRecordAnalysis } from "../records/use-record-library";

type Exchange = { id: number; question: string; answer: AskAnswer };

export function AskRenewView({ patient }: { patient: Patient }) {
  const analysis = useRecordAnalysis(patient.patientId);
  const [question, setQuestion] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const latest = useRef<HTMLLIElement>(null);

  useEffect(() => {
    latest.current?.scrollIntoView({ block: "nearest" });
  }, [exchanges.length]);

  function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setExchanges((current) => [...current, { id: Date.now(), question: trimmed, answer: askRenew(trimmed, analysis) }]);
    setQuestion("");
  }

  return (
    <div className="space-y-6">
      <PageHeading title="Ask RENEW">
        <p>
          Ask about your own medical records in plain language, or ask what a medical word or abbreviation means, like &ldquo;What does HTN mean?&rdquo;
          Answers about you come only from your documents and show where each fact came from. Ask RENEW does not give medical advice or guess.
        </p>
      </PageHeading>

      {!analysis && (
        <section className={cardClass}>
          <p className="text-slate-700">Ask RENEW needs records to answer from.</p>
          <div className="mt-3 flex flex-wrap items-start gap-3">
            <Link href="/handoff-intelligence" className={buttonClass}>Upload documents</Link>
          </div>
        </section>
      )}

      <section className={cardClass} aria-label="Conversation">
        {exchanges.length === 0 && <p className="text-sm text-slate-700">Try a question below, or type your own.</p>}
        <ol className="grid gap-5" aria-live="polite">
          {exchanges.map(({ id, question: asked, answer }, index) => (
            <li key={id} ref={index === exchanges.length - 1 ? latest : undefined} className="grid gap-2">
              <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-teal-800 px-4 py-2 font-semibold text-ink">{asked}</p>
              <div className="max-w-[95%] rounded-2xl rounded-bl-sm border border-slate-200 bg-canvas p-4">
                <div className="grid gap-1.5 text-navy">
                  {answer.lines.map((line, lineIndex) => <p key={lineIndex} className="wrap-anywhere">{line}</p>)}
                </div>
                {answer.links.length > 0 && (
                  <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {answer.links.map((link) => <Link key={link.href} href={link.href} className={linkClass}>{link.label}</Link>)}
                  </p>
                )}
                {answer.sources.length > 0 && (
                  <details className="mt-3">
                    <summary className="w-fit cursor-pointer py-1 text-sm font-semibold text-teal-800">Sources ({answer.sources.length})</summary>
                    <SourceExcerpts sources={answer.sources} />
                  </details>
                )}
                <p className="mt-3 border-t border-slate-200 pt-2 text-xs text-slate-600"><span className="font-semibold">How sure is this?</span> {answer.uncertainty}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-5 flex flex-wrap gap-2">
          {suggestedQuestions.map((suggestion) => (
            <button key={suggestion} type="button" onClick={() => ask(suggestion)}
              className="min-h-11 rounded-full border border-slate-300 px-4 text-sm text-navy hover:border-teal-700 hover:text-teal-900">
              {suggestion}
            </button>
          ))}
        </div>
        <form className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); ask(question); }}>
          <label htmlFor="ask-renew-question" className="sr-only">Your question</label>
          <input id="ask-renew-question" value={question} onChange={(event) => setQuestion(event.currentTarget.value)} maxLength={300}
            placeholder="For example: Why are there two blood pressure medicines?" autoComplete="off"
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-surface px-3 text-base text-navy" />
          <button type="submit" className={buttonClass}>Ask</button>
        </form>
      </section>
    </div>
  );
}
