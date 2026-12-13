"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { demoPatients } from "@/src/data/demo-patients";
import { askStethy, stethyGreeting, type StethyAnswer } from "@/src/lib/stethy-guide";
import { useDemoResetVersion } from "../components/use-health-information-storage";
import { SourceExcerpts } from "../records/record-ui";
import { useRecordAnalysis } from "../records/use-record-library";
import { StethyMascot } from "./stethy-mascot";
import { openStethyEvent, readStethyState, serverStethyState, subscribeToStethy, updateStethyState, type StethyMessage } from "./stethy-store";

const highlightMs = 4000;

function nextId() {
  return Date.now() + Math.random();
}

/** Lights up the sidebar link for a page, so the person can see where Stethy is pointing. */
function highlightNavigation(href: string) {
  const links = document.querySelectorAll<HTMLElement>(`[data-stethy-target="${CSS.escape(href)}"]`);
  links.forEach((link) => {
    link.classList.remove("stethy-highlight");
    void link.offsetWidth;
    link.classList.add("stethy-highlight");
    window.setTimeout(() => link.classList.remove("stethy-highlight"), highlightMs);
  });
}

function StethyReply({ answer }: { answer: StethyAnswer }) {
  return (
    <div className="grid gap-1.5">
      {answer.lines.map((line, index) => <p key={index} className="wrap-anywhere">{line}</p>)}
      {answer.links.length > 0 && (
        <p className="mt-1 flex flex-wrap gap-2">
          {answer.links.map((link) => (
            <Link key={link.href} href={link.href}
              className="inline-flex min-h-9 items-center rounded-full bg-teal-800 px-3 text-sm font-semibold text-ink hover:bg-teal-900">
              {link.label} <span aria-hidden="true" className="ml-1">&rarr;</span>
            </Link>
          ))}
        </p>
      )}
      {answer.sources.length > 0 && (
        <details className="mt-1">
          <summary className="w-fit cursor-pointer py-1 text-sm font-semibold text-teal-800">Where this came from ({answer.sources.length})</summary>
          <SourceExcerpts sources={answer.sources} />
        </details>
      )}
      {answer.uncertainty && <p className="mt-1 border-t border-slate-200 pt-1.5 text-xs text-slate-600"><span className="font-semibold">How sure is this?</span> {answer.uncertainty}</p>}
    </div>
  );
}

export function StethyAssistant({ view }: { view?: string }) {
  const [patient] = demoPatients;
  const analysis = useRecordAnalysis(patient?.patientId);
  const resetVersion = useDemoResetVersion();
  const state = useSyncExternalStore(subscribeToStethy, readStethyState, serverStethyState);
  const [question, setQuestion] = useState("");
  const [showTeaser, setShowTeaser] = useState(false);
  const panelId = useId();
  const titleId = useId();
  const input = useRef<HTMLInputElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const latest = useRef<HTMLLIElement>(null);
  const { open, messages } = state;

  // Answers about records that were cleared do not stay on screen.
  useEffect(() => {
    if (state.resetVersion !== undefined && state.resetVersion !== resetVersion && state.messages.length) {
      updateStethyState((current) => ({ ...current, messages: [], greetedView: undefined, resetVersion }));
    }
  }, [resetVersion, state.resetVersion, state.messages.length]);

  // When the chat is open on a new page, Stethy explains where you are.
  useEffect(() => {
    if (!open || state.greetedView === view) return;
    // Next.js can keep the previous page mounted in the background, so check the latest state before greeting.
    updateStethyState((current) => current.greetedView === view ? current : {
      ...current,
      greetedView: view,
      resetVersion,
      messages: [...current.messages, { id: nextId(), from: "stethy", answer: stethyGreeting(view, current.messages.length === 0) }],
    });
  }, [open, view, state.greetedView, resetVersion]);

  // A friendly "Need a hand?" bubble, once per visit.
  useEffect(() => {
    if (open || state.teaserDismissed) return;
    const show = window.setTimeout(() => setShowTeaser(true), 1200);
    const hide = window.setTimeout(() => setShowTeaser(false), 9000);
    return () => { window.clearTimeout(show); window.clearTimeout(hide); };
  }, [open, state.teaserDismissed]);

  useEffect(() => {
    function openFromElsewhere() {
      updateStethyState((current) => ({ ...current, open: true, teaserDismissed: true }));
    }
    window.addEventListener(openStethyEvent, openFromElsewhere);
    return () => window.removeEventListener(openStethyEvent, openFromElsewhere);
  }, []);

  useEffect(() => {
    if (!open) return;
    input.current?.focus({ preventScroll: true });
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      updateStethyState((current) => ({ ...current, open: false }));
      launcher.current?.focus();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  const lastMessage = messages.at(-1);
  useEffect(() => {
    latest.current?.scrollIntoView({ block: "nearest" });
    if (lastMessage?.from === "stethy" && lastMessage.answer.highlight) highlightNavigation(lastMessage.answer.highlight);
  }, [lastMessage]);

  function setOpen(next: boolean) {
    setShowTeaser(false);
    updateStethyState((current) => ({ ...current, open: next, teaserDismissed: true }));
    if (!next) launcher.current?.focus();
  }

  function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const answer = askStethy(trimmed, analysis, view);
    updateStethyState((current) => ({
      ...current,
      resetVersion,
      messages: [...current.messages, { id: nextId(), from: "you", text: trimmed }, { id: nextId(), from: "stethy", answer }],
    }));
    setQuestion("");
  }

  function startOver() {
    updateStethyState((current) => ({ ...current, messages: [], greetedView: undefined }));
  }

  return (
    <div data-dashboard-chrome className="stethy-root">
      {open && (
        <section
          id={panelId}
          role="dialog"
          aria-labelledby={titleId}
          className="fixed inset-x-3 bottom-24 z-40 flex max-h-[min(36rem,calc(100dvh-8rem))] flex-col overflow-hidden rounded-2xl border border-teal-300/30 bg-surface shadow-2xl sm:inset-x-auto sm:right-6 sm:w-[24rem]"
        >
          <header className="flex items-center gap-3 border-b border-slate-200 bg-teal-50 px-4 py-3">
            <StethyMascot idPrefix="stethy-header" className="size-10 shrink-0" animated={false} />
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="font-bold text-navy">Stethy</h2>
              <p className="text-xs text-slate-600">Your RENEW helper</p>
            </div>
            {messages.length > 1 && (
              <button type="button" onClick={startOver} className="min-h-9 rounded-lg px-2 text-xs font-semibold text-slate-600 hover:text-navy">Start over</button>
            )}
            <button type="button" onClick={() => setOpen(false)} aria-label="Close Stethy"
              className="grid size-9 place-items-center rounded-lg text-xl text-slate-600 hover:bg-teal-100 hover:text-navy">&times;</button>
          </header>

          <ol aria-live="polite" className="grid flex-1 content-start gap-3 overflow-y-auto px-4 py-4 text-sm">
            {messages.map((message: StethyMessage, index) => (
              <li key={message.id} ref={index === messages.length - 1 ? latest : undefined}
                className={message.from === "you" ? "ml-auto max-w-[85%]" : "flex max-w-[95%] items-start gap-2"}>
                {message.from === "you" ? (
                  <p className="rounded-2xl rounded-br-sm bg-teal-800 px-3.5 py-2 font-semibold text-ink">
                    <span className="sr-only">You said: </span>{message.text}
                  </p>
                ) : (
                  <>
                    <StethyMascot idPrefix={`stethy-msg-${index}`} className="mt-0.5 size-7 shrink-0" animated={false} />
                    <div className={`min-w-0 rounded-2xl rounded-tl-sm border bg-canvas px-3.5 py-2.5 text-navy ${
                      message.answer.safety === "emergency" ? "border-2 border-rose-800 font-semibold"
                        : message.answer.safety === "medical-advice" ? "border-teal-300/60" : "border-slate-200"}`}>
                      <span className="sr-only">Stethy said: </span>
                      <StethyReply answer={message.answer} />
                    </div>
                  </>
                )}
              </li>
            ))}
          </ol>

          <form className="flex gap-2 border-t border-slate-200 p-3" onSubmit={(event) => { event.preventDefault(); ask(question); }}>
            <label htmlFor={`${panelId}-question`} className="sr-only">Ask Stethy</label>
            <input id={`${panelId}-question`} ref={input} value={question} onChange={(event) => setQuestion(event.currentTarget.value)} maxLength={300}
              placeholder="Ask me anything…" autoComplete="off"
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-surface px-3 text-base text-navy" />
            <button type="submit" className="inline-flex min-h-11 items-center rounded-lg bg-teal-800 px-4 text-sm font-semibold text-ink hover:bg-teal-900">Ask</button>
          </form>
        </section>
      )}

      {showTeaser && !open && (
        <div className="stethy-teaser fixed right-24 bottom-9 z-40 max-w-[13rem] rounded-2xl rounded-br-sm border border-teal-300/30 bg-surface px-3.5 py-2 text-sm text-navy shadow-xl">
          <p>Hi, I&rsquo;m Stethy! Need a hand?</p>
          <button type="button" onClick={() => { setShowTeaser(false); updateStethyState((current) => ({ ...current, teaserDismissed: true })); }}
            aria-label="Dismiss" className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full border border-slate-300 bg-surface text-xs text-slate-600">&times;</button>
        </div>
      )}

      <button
        ref={launcher}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? "Close Stethy" : "Chat with Stethy, your RENEW helper"}
        className="stethy-launcher fixed right-4 bottom-4 z-40 grid size-[4.5rem] place-items-center rounded-full border-2 border-teal-300 bg-surface shadow-2xl hover:border-teal-600 sm:right-6 sm:bottom-6"
      >
        <StethyMascot idPrefix="stethy-launcher" className="size-14" />
      </button>
    </div>
  );
}
