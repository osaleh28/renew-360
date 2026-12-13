"use client";

import { useEffect } from "react";

const beatWidth = 300;
const baseline = 100;

/** One heartbeat: flat line, P wave, sharp QRS spike, T wave, flat line. */
function beat(x: number) {
  const at = (dx: number, y: number) => `L${x + dx} ${y}`;
  return [
    at(70, baseline),
    `Q${x + 85} ${baseline - 14} ${x + 100} ${baseline}`, // P wave
    at(122, baseline),
    at(130, baseline + 14), // Q
    at(146, baseline - 82), // R
    at(160, baseline + 30), // S
    at(172, baseline),
    at(196, baseline),
    `Q${x + 222} ${baseline - 26} ${x + 248} ${baseline}`, // T wave
    at(beatWidth, baseline),
  ].join(" ");
}

const beats = 4;
const ekgPath = `M0 ${baseline} ` + Array.from({ length: beats }, (_, index) => beat(index * beatWidth)).join(" ");

/** Fades to evergreen, then draws a mint heartbeat across the screen for 3 seconds, then calls onDone. */
export function EkgTransition({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(onDone, reduced ? 900 : 3600);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  return (
    <div className="ekg-overlay fixed inset-0 z-50 grid place-items-center bg-ink" role="status" aria-live="polite">
      <span className="sr-only">Signing you in</span>
      <svg viewBox={`0 0 ${beatWidth * beats} 200`} preserveAspectRatio="none" aria-hidden="true" className="h-48 w-full sm:h-64">
        <defs>
          <linearGradient id="ekg-gold" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#1a8763" />
            <stop offset="0.5" stopColor="#5cd6a9" />
            <stop offset="1" stopColor="#d5f1e4" />
          </linearGradient>
          <filter id="ekg-glow" x="-10%" y="-50%" width="120%" height="200%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <path className="ekg-line" d={ekgPath} pathLength={1} fill="none" stroke="url(#ekg-gold)" strokeWidth="4"
          strokeLinecap="round" strokeLinejoin="round" filter="url(#ekg-glow)" />
      </svg>
    </div>
  );
}
