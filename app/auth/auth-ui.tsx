"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BrandMark } from "../components/brand-logo";
import { BrandTagline } from "../components/brand-tagline";
import { productName } from "../dashboard-content";
import { googleAccount, readGoogleCredential } from "./accounts";
import { EkgTransition } from "./ekg-transition";
import { saveAccounts, startSession, useAuth } from "./use-auth";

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

type GoogleId = {
  initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void;
  renderButton: (element: HTMLElement, options: Record<string, string | number>) => void;
};

const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

/** "Continue with Google" using Google Identity Services. It needs NEXT_PUBLIC_GOOGLE_CLIENT_ID to be set. */
export function GoogleSignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const { accounts } = useAuth();
  const container = useRef<HTMLDivElement>(null);
  const latest = useRef({ accounts, onSignedIn });
  const [error, setError] = useState("");
  useEffect(() => {
    latest.current = { accounts, onSignedIn };
  });

  useEffect(() => {
    if (!googleClientId || !container.current) return;
    const element = container.current;
    const render = () => {
      const google = (window as unknown as { google?: { accounts: { id: GoogleId } } }).google;
      if (!google) return;
      google.accounts.id.initialize({
        client_id: googleClientId,
        callback: ({ credential }) => {
          const profile = readGoogleCredential(credential);
          if (!profile) {
            setError("Google sign-in did not return a verified email. Try again or use your email and password.");
            return;
          }
          try {
            const { account, accounts: next } = googleAccount(latest.current.accounts, profile, Date.now());
            saveAccounts(next);
            startSession(account);
            latest.current.onSignedIn();
          } catch {
            setError("Could not save your sign-in in this browser.");
          }
        },
      });
      google.accounts.id.renderButton(element, {
        theme: "filled_black", size: "large", shape: "pill", text: "continue_with", width: Math.min(element.clientWidth || 360, 400),
      });
    };
    const existing = document.querySelector<HTMLScriptElement>("script[data-google-identity]");
    if (existing) {
      if ((window as unknown as { google?: unknown }).google) render();
      else existing.addEventListener("load", render, { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.dataset.googleIdentity = "";
    script.addEventListener("load", render, { once: true });
    script.addEventListener("error", () => setError("Google sign-in could not load. Check your connection or use your email and password."), { once: true });
    document.head.append(script);
  }, []);

  if (!googleClientId) {
    return (
      <div>
        <button type="button" disabled aria-describedby="google-unavailable"
          className="flex min-h-11 w-full items-center justify-center gap-3 rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-600 opacity-70">
          <GoogleMark /> Continue with Google
        </button>
        <p id="google-unavailable" className="mt-1.5 text-center text-xs text-slate-500">Google sign-in is not set up on this site yet.</p>
      </div>
    );
  }
  return (
    <div>
      <div ref={container} className="flex min-h-11 justify-center" />
      {error && <p role="alert" className="mt-2 text-sm text-slate-700">{error}</p>}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-5">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.3-.4-3.5z" />
    </svg>
  );
}

export function OrDivider() {
  return (
    <div className="my-5 flex items-center gap-3 text-xs font-semibold tracking-wide text-slate-500 uppercase" aria-hidden="true">
      <span className="h-px flex-1 bg-slate-200" /> or <span className="h-px flex-1 bg-slate-200" />
    </div>
  );
}
