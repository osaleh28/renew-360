"use client";

import { useCallback, useState, type ReactNode } from "react";
import { BrandMark } from "../components/brand-logo";
import { BrandTagline } from "../components/brand-tagline";
import { productName } from "../dashboard-content";
import { EkgTransition } from "./ekg-transition";

export const fieldClass = "mt-1.5 block min-h-11 w-full rounded-lg border border-slate-300 bg-surface px-3 text-base text-navy focus:border-teal-700";
export const primaryButtonClass = "min-h-11 w-full rounded-lg bg-teal-800 px-4 text-sm font-semibold text-ink hover:bg-teal-900 disabled:opacity-60";

/** The centered RENEW 360 logo above every sign-in screen. */
export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-8 sm:px-8">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center text-center">
          <div className="auth-logo"><BrandMark idPrefix="auth-logo" /></div>
          <p aria-hidden="true" className="mt-4 flex items-baseline gap-3 text-4xl">
            <span className="brand-wordmark">RENEW</span>
            <span className="brand-number">360</span>
          </p>
          <span className="sr-only">{productName}</span>
          <BrandTagline className="mt-4 text-sm" />
        </div>
        <section aria-labelledby="auth-heading" className="mt-8 rounded-2xl border border-slate-200 bg-surface p-6 shadow-sm sm:p-8">
          <h1 id="auth-heading" className="text-2xl font-bold tracking-tight text-navy">{title}</h1>
          {children}
        </section>
        <p className="mt-6 text-center text-xs text-slate-500">
          Demonstration only. Accounts are saved in this browser, not on a secure server. Do not use a real password or real
          health information.
        </p>
      </div>
    </main>
  );
}

/** Plays the heartbeat transition, then opens Home, or `destination`. Call `begin` after a successful sign-in. */
export function useSignInTransition() {
  const [destination, setDestination] = useState<string>();
  const finish = useCallback(() => window.location.replace(destination ?? "/"), [destination]);
  return { begin: (to = "/") => setDestination(to), overlay: destination ? <EkgTransition onDone={finish} /> : null };
}

export function OrDivider() {
  return (
    <div className="my-5 flex items-center gap-3 text-xs font-semibold tracking-wide text-slate-500 uppercase" aria-hidden="true">
      <span className="h-px flex-1 bg-slate-200" /> or <span className="h-px flex-1 bg-slate-200" />
    </div>
  );
}
