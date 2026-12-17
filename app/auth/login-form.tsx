"use client";

import Link from "next/link";
import { useState } from "react";
import { verifyPassword } from "./accounts";
import { AuthLayout, fieldClass, GoogleSignIn, OrDivider, primaryButtonClass, useSignInTransition } from "./auth-ui";
import { demoEmail, demoPassword, isDemoEmail, withDemoAccount } from "./demo-account";
import { saveAccounts, startSession, useAuth } from "./use-auth";

export function LoginForm() {
  const { accounts } = useAuth();
  const { begin, overlay } = useSignInTransition();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  const [startingDemo, setStartingDemo] = useState(false);
  const [demoError, setDemoError] = useState("");
  async function startDemo() {
    setStartingDemo(true);
    setDemoError("");
    try {
      const demo = await withDemoAccount(accounts, Date.now());
      if (demo.created) saveAccounts(demo.accounts);
      startSession(demo.account);
      begin("/my-documents?sample=1");
    } catch {
      setDemoError("The demo could not start in this browser. Check that site data is allowed, then try again.");
      setStartingDemo(false);
    }
  }

  return (
    <>
      <AuthLayout title="Log in">
        <section aria-labelledby="demo-box-heading" className="mt-5 rounded-xl border border-teal-200 bg-teal-50 p-4">
          <h2 id="demo-box-heading" className="text-base font-bold text-navy">Try the demo</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-700">
            Sign in as Jonah, a fictional patient, and RENEW loads his six sample medical records for you.
          </p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="font-semibold text-slate-700">Email</dt>
            <dd className="font-mono text-navy select-all">{demoEmail}</dd>
            <dt className="font-semibold text-slate-700">Password</dt>
            <dd className="font-mono text-navy select-all">{demoPassword}</dd>
          </dl>
          <button type="button" onClick={() => void startDemo()} disabled={startingDemo} className={`mt-3 ${primaryButtonClass}`}>
            {startingDemo ? "Starting the demo…" : "Sign in to the demo"}
          </button>
          {demoError && <p role="alert" className="mt-2 text-sm font-semibold text-rose-800">{demoError}</p>}
        </section>
        <OrDivider />
        <div>
          <GoogleSignIn onSignedIn={begin} />
        </div>
        <OrDivider />
        <form noValidate className="space-y-4" onSubmit={async (event) => {
          event.preventDefault();
          if (!email.trim() || !password) {
            setError("Enter your email and password.");
            return;
          }
          setChecking(true);
          let known = accounts;
          if (isDemoEmail(email)) {
            // The demo login works in any browser: make the demo account the first time it is used here.
            const demo = await withDemoAccount(accounts, Date.now()).catch(() => undefined);
            if (demo?.created) saveAccounts(demo.accounts);
            if (demo) known = demo.accounts;
          }
          const account = await verifyPassword(known, email, password).catch(() => undefined);
          setChecking(false);
          if (!account) {
            setError("That email and password do not match an account in this browser.");
            return;
          }
          setError("");
          startSession(account);
          begin();
        }}>
          <div>
            <label htmlFor="login-email" className="text-sm font-semibold text-navy">Email address</label>
            <input id="login-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.currentTarget.value)}
              aria-invalid={error ? true : undefined} aria-describedby={error ? "login-error" : undefined} className={fieldClass} />
          </div>
          <div>
            <label htmlFor="login-password" className="text-sm font-semibold text-navy">Password</label>
            <input id="login-password" type="password" autoComplete="current-password" value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
              aria-invalid={error ? true : undefined} aria-describedby={error ? "login-error" : undefined} className={fieldClass} />
          </div>
          {error && <p id="login-error" role="alert" className="text-sm font-semibold text-rose-800">{error}</p>}
          <button type="submit" disabled={checking} className={primaryButtonClass}>{checking ? "Checking…" : "Log in"}</button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-700">
          New to RENEW 360?{" "}
          <Link href="/signup" className="font-semibold text-teal-800 underline underline-offset-4 hover:text-teal-950">Sign up</Link>
        </p>
        <p className="mt-2 text-center text-sm text-slate-700">
          Want the step-by-step version?{" "}
          <Link href="/demo" className="font-semibold text-teal-800 underline underline-offset-4 hover:text-teal-950">Open the demo page</Link>
        </p>
      </AuthLayout>
      {overlay}
    </>
  );
}
