"use client";

import Link from "next/link";
import { useState } from "react";
import { verifyPassword } from "./accounts";
import { AuthLayout, fieldClass, GoogleSignIn, OrDivider, primaryButtonClass, useSignInTransition } from "./auth-ui";
import { startSession, useAuth } from "./use-auth";

export function LoginForm() {
  const { accounts } = useAuth();
  const { begin, overlay } = useSignInTransition();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  return (
    <>
      <AuthLayout title="Log in">
        <div className="mt-5">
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
          const account = await verifyPassword(accounts, email, password).catch(() => undefined);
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
          New to RENEW Health?{" "}
          <Link href="/signup" className="font-semibold text-teal-800 underline underline-offset-4 hover:text-teal-950">Sign up</Link>
        </p>
      </AuthLayout>
      {overlay}
    </>
  );
}
