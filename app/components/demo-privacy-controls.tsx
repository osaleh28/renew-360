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

export function DemoDataBoundary({ children }: { children: ReactNode }) {
  const resetVersion = useDemoResetVersion();
  return <Fragment key={resetVersion}>{children}</Fragment>;
}
