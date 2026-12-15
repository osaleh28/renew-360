"use client";

import { useEffect, useState } from "react";

/** Typical AI read time; the bar is about two-thirds full by then. */
const typicalSeconds = 5;

/**
 * Estimated progress while the AI read runs. OpenAI does not report progress for one request,
 * so the bar fills quickly at first, slows as it nears the end, and never claims to be done;
 * it disappears when the results arrive.
 */
export function estimatedPercent(elapsedSeconds: number): number {
  return Math.round(95 * (1 - Math.exp(-elapsedSeconds / typicalSeconds)));
}

export function AiReadProgress() {
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setPercent(estimatedPercent((Date.now() - started) / 1000)), 200);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="mt-1 max-w-md">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold text-navy">Analyzing with RENEW’s reader and AI…</span>
        <span className="tabular-nums text-slate-600" aria-hidden="true">{percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Analysis progress (estimated)"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-teal-300 to-teal-800 transition-[width] duration-200 ease-linear"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-1 text-xs text-slate-600">Sorting it into medications, allergies, diagnoses, and follow-up. This usually takes a few seconds.</p>
    </div>
  );
}
