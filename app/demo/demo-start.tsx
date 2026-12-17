"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthLayout, primaryButtonClass } from "../auth/auth-ui";
import { demoEmail, demoPassword, withDemoAccount } from "../auth/demo-account";
import { saveAccounts, startSession, useAuth } from "../auth/use-auth";
import { requestDemoDataReset } from "../components/demo-data-reset";

const secondaryButtonClass = "min-h-11 w-full rounded-lg border border-teal-200 bg-surface px-4 text-sm font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-60";

/** The public demo page: the shared demo login, then one button that loads Jonah's sample records. */
export function DemoStart() {
  const auth = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cleared, setCleared] = useState(false);
  const signedInAsDemo = auth.status === "signed-in" && auth.account.email === demoEmail;
  const signedInAsSomeoneElse = auth.status === "signed-in" && !signedInAsDemo;

  async function signIn() {
    setBusy(true);
    setError("");
    try {
      const demo = await withDemoAccount(auth.accounts, Date.now());
      if (demo.created) saveAccounts(demo.accounts);
      startSession(demo.account);
    } catch {
      setError("The demo could not start in this browser. Check that cookies and site data are allowed, then try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Try the RENEW 360 demo">
      <p className="mt-2 text-sm leading-relaxed text-slate-700">
        Meet Jonah, a fictional patient who just came home from prison with a stack of medical papers. Sign in as him and load
        his six sample records to see how RENEW 360 reads them, finds what doesn&rsquo;t match, and gets him ready for his next visit.
      </p>

      <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50 p-4">
        <h2 className="text-sm font-bold text-navy">Demo login</h2>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="font-semibold text-slate-700">Email</dt>
          <dd className="font-mono text-navy select-all">{demoEmail}</dd>
          <dt className="font-semibold text-slate-700">Password</dt>
          <dd className="font-mono text-navy select-all">{demoPassword}</dd>
        </dl>
        <p className="mt-2 text-xs text-slate-600">You can also type these on the <Link href="/login" className="font-semibold text-teal-800 underline underline-offset-4">log in page</Link>.</p>
      </div>

      <ol className="mt-6 space-y-5">
        <li>
          <h2 className="text-sm font-bold text-navy">Step 1 · Sign in</h2>
          {signedInAsDemo ? (
            <p role="status" className="mt-2 text-sm font-semibold text-teal-800">You&rsquo;re signed in to the demo.</p>
          ) : (
            <>
              {signedInAsSomeoneElse && (
                <p className="mt-2 text-sm text-slate-700">You&rsquo;re signed in as {auth.account.email}. Signing in to the demo switches accounts; your own data stays saved for when you sign back in.</p>
              )}
              <button type="button" onClick={() => void signIn()} disabled={busy || auth.status === "unknown"} className={`mt-2 ${primaryButtonClass}`}>
                {busy ? "Signing in…" : "Sign in to the demo"}
              </button>
            </>
          )}
          {error && <p role="alert" className="mt-2 text-sm font-semibold text-rose-800">{error}</p>}
        </li>
        <li>
          <h2 className={`text-sm font-bold ${signedInAsDemo ? "text-navy" : "text-slate-500"}`}>Step 2 · Load Jonah&rsquo;s sample records</h2>
          <p className="mt-1 text-sm text-slate-600">Opens My Documents and reads all six records for you.</p>
          {signedInAsDemo ? (
            <Link href="/my-documents?sample=1" className={`mt-2 inline-flex items-center justify-center ${primaryButtonClass}`}>Load sample records</Link>
          ) : (
            <button type="button" disabled className={`mt-2 ${primaryButtonClass}`}>Load sample records</button>
          )}
        </li>
      </ol>

      {signedInAsDemo && (
        <div className="mt-6 grid gap-2 border-t border-slate-200 pt-5">
          <Link href="/" className={`inline-flex items-center justify-center ${secondaryButtonClass}`}>Go to Home</Link>
          <button type="button" onClick={() => setCleared(requestDemoDataReset() === "cleared")} className={secondaryButtonClass}>
            Start the demo over
          </button>
          {cleared && <p role="status" className="text-sm font-semibold text-teal-800">The demo is empty again. Load the sample records to start over.</p>}
        </div>
      )}
    </AuthLayout>
  );
}
