"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type Ref } from "react";
import type { Patient } from "../../src/types/patient";
import { readHealthInformationSnapshot, subscribeToHealthInformationStorage } from "../components/use-health-information-storage.ts";
import type { NavigatorAnswer } from "./navigator-answers.ts";
import {
  followUpLabel, initialNavigatorStep, navigatorTopics, nextNavigatorStep, readNavigatorFollowUp,
  type NavigatorChoice, type NavigatorFollowUp, type NavigatorStep, type NavigatorTopic,
} from "./navigator-conversation.ts";

export function NavigatorAnswerPanel({ question, answer, headingRef }: {
  question: NavigatorFollowUp;
  answer: NavigatorAnswer;
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  const heading = useId();

  return (
    <section aria-labelledby={heading} className="space-y-3 rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
      <h2 ref={headingRef} id={heading} tabIndex={-1} className="text-xl font-bold text-navy">{followUpLabel(question)}</h2>
      <p className="text-sm leading-relaxed text-slate-700">{answer.summary}</p>
      {answer.items.length > 0 && (
        <ul className="list-disc space-y-2 ps-5 text-sm leading-relaxed wrap-anywhere text-slate-700">
          {answer.items.map((item, index) => <li key={index}>{item}</li>)}
        </ul>
      )}
      <ul className="flex flex-wrap gap-2" aria-label="Related RENEW Health tools">
        {answer.links.map(({ href, label }) => (
          <li key={href}>
            <a href={href} className="inline-flex min-h-11 items-center rounded-lg border border-teal-800 px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-50">
              {label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

const choiceClass = "min-h-14 w-full rounded-lg border border-teal-700 bg-surface px-4 py-3 text-left text-base font-semibold text-navy hover:bg-teal-50";
const navigationClass = "min-h-11 rounded-lg border border-slate-300 bg-surface px-4 py-2 text-sm font-semibold text-navy hover:bg-slate-50";
const topicChoices = Object.keys(navigatorTopics) as NavigatorTopic[];

export function GuidedNavigator({ patient }: { patient: Patient }) {
  const [step, setStep] = useState<NavigatorStep>(initialNavigatorStep);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shouldFocus = useRef(false);
  const headingId = useId();
  const snapshot = useSyncExternalStore(
    subscribeToHealthInformationStorage,
    () => step.screen === "answer" ? JSON.stringify(readNavigatorFollowUp(step.question, patient, readHealthInformationSnapshot)) : null,
    () => null,
  );
  const answer = snapshot ? JSON.parse(snapshot) as NavigatorAnswer : undefined;

  useEffect(() => {
    if (shouldFocus.current && headingRef.current) {
      headingRef.current.focus();
      shouldFocus.current = false;
    }
  }, [step]);

  function choose(choice: NavigatorChoice) {
    const next = nextNavigatorStep(step, choice);
    if (next === step) return;
    shouldFocus.current = true;
    setStep(next);
  }

  const topic = step.screen === "topics" ? undefined : navigatorTopics[step.topic];

  return (
    <div className="space-y-4">
      {step.screen !== "topics" && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Conversation controls">
          <button type="button" className={navigationClass} onClick={() => choose({ kind: "back" })}>Back</button>
          <button type="button" className={navigationClass} onClick={() => choose({ kind: "start-over" })}>Start Over</button>
        </div>
      )}
      {step.screen === "answer" && answer ? (
        <NavigatorAnswerPanel question={step.question} answer={answer} headingRef={headingRef} />
      ) : (
        <section aria-labelledby={headingId} className="space-y-4 rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
          <div className="space-y-2">
            <h2 ref={headingRef} id={headingId} tabIndex={-1} className="text-xl font-bold text-navy">{topic?.title ?? "What would you like help with?"}</h2>
            {topic && <p className="text-sm leading-relaxed text-slate-700">{topic.response}</p>}
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {topic ? topic.followUps.map((question) => (
              <li key={question}>
                <button type="button" className={choiceClass} onClick={() => choose({ kind: "follow-up", question })}>
                  {followUpLabel(question)}
                </button>
              </li>
            )) : topicChoices.map((topic) => (
              <li key={topic}>
                <button type="button" className={choiceClass} onClick={() => choose({ kind: "topic", topic })}>
                  {navigatorTopics[topic].title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
