"use client";

import { Fragment, useState, type ReactNode } from "react";
import { requestDemoDataReset } from "./demo-data-reset.ts";
import { useDemoResetVersion } from "./use-health-information-storage.ts";

export function ClearDemoDataButton() {
  const [result, setResult] = useState<"cleared" | "unavailable">();

  function clearDemoData() {
    const outcome = requestDemoDataReset();
    if (outcome !== "cancelled") setResult(outcome);
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <button type="button" onClick={clearDemoData} className="min-h-11 rounded-md border border-slate-300 px-3 text-sm font-semibold text-navy hover:bg-slate-50">
        Clear Saved Data
      </button>
      <p role="status" className="text-sm text-slate-700">
        {result === "cleared" && "Saved data cleared from this browser."}
        {result === "unavailable" && "Some saved data may remain. Clear this site’s data in your browser settings."}
      </p>
    </div>
  );
}

/** The bottom of Home: says exactly what clearing removes and what stays, so the button is not a surprise. */
export function ClearSavedDataSection() {
  return (
    <section aria-labelledby="clear-saved-data-heading" className="mt-10 rounded-2xl border border-slate-200 bg-surface p-5 sm:p-6">
      <h2 id="clear-saved-data-heading" className="text-lg font-bold text-navy">Start over</h2>
      <p className="mt-1 max-w-3xl text-sm text-slate-700">
        Clearing removes everything RENEW 360 saved for your account in this browser: your documents, discrepancy answers, visit
        questions, and the conditions, medications, and allergies you added. Your account, name, and date of birth stay, so you can
        still log in. Other accounts on this browser are not affected. You will be asked to confirm first.
      </p>
      <div className="mt-4"><ClearDemoDataButton /></div>
    </section>
  );
}

export function DemoDataBoundary({ children }: { children: ReactNode }) {
  const resetVersion = useDemoResetVersion();
  return <Fragment key={resetVersion}>{children}</Fragment>;
}
