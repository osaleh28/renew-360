import type { Metadata } from "next";
import Link from "next/link";
import { productName, productTagline } from "../dashboard-content";

export const metadata: Metadata = { title: "Patient Login" };

const disabledInput = "mt-1.5 block min-h-11 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3 text-base text-slate-600";

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-5 sm:px-8 sm:py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:grid-cols-[2fr_3fr]">
        <header className="welcome-panel flex flex-col gap-3 bg-navy px-6 py-6 text-white sm:px-8 md:gap-8 md:p-10">
          <div className="flex items-center gap-3">
            <span className="brand-mark" aria-hidden="true" />
            <span className="text-xl font-bold tracking-tight">{productName}</span>
          </div>
          <p className="max-w-xs text-base leading-snug text-teal-50 md:text-3xl md:font-semibold md:tracking-tight">
            {productTagline}
          </p>
        </header>

        <section aria-labelledby="login-heading" className="min-w-0 p-6 sm:p-8 md:p-10">
          <h1 id="login-heading" className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">Welcome back</h1>
          <p id="sign-in-status" className="mt-3 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2.5 text-sm text-teal-950">
            Patient accounts are not available yet.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-email" className="text-sm font-semibold text-navy">Email address</label>
              <input id="login-email" type="email" disabled className={disabledInput} />
            </div>
            <div>
              <label htmlFor="login-password" className="text-sm font-semibold text-navy">Password</label>
              <input id="login-password" type="password" disabled className={disabledInput} />
            </div>
            <button type="button" disabled aria-describedby="sign-in-status" className="min-h-11 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-4 text-sm font-semibold text-slate-600">
              Sign In (unavailable)
            </button>
          </div>

          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
            <a href="#account-availability" aria-describedby="account-availability" className="inline-flex min-h-11 items-center rounded-sm font-semibold text-teal-800 underline underline-offset-4 hover:text-teal-950">
              Create Account
            </a>
            <span id="account-availability" tabIndex={-1} className="scroll-mt-4 rounded-sm text-slate-600 target:bg-teal-50 target:text-teal-950">Coming soon.</span>
          </p>

          <div className="mt-3 border-t border-slate-200 pt-5">
            <p id="demo-privacy-notice" className="mb-3 text-sm text-slate-700">
              Use fictional data only. Do not enter or upload real patient information.
            </p>
            <Link href="/" prefetch={false} aria-describedby="demo-privacy-notice" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-navy px-4 text-sm font-semibold text-white hover:bg-teal-950">
              Explore Demo <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
