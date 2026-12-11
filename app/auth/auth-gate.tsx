"use client";

import { useEffect, type ReactNode } from "react";
import { endSession, useAuth } from "./use-auth";

/** Sends signed-out visitors to the login page. Pages still prerender; the check runs in the browser. */
export function AuthGate({ children }: { children: ReactNode }) {
  const auth = useAuth();
  useEffect(() => {
    if (auth.status === "signed-out") window.location.replace("/login");
  }, [auth.status]);
  if (auth.status === "signed-out") return <div className="fixed inset-0 z-50 bg-black" aria-hidden="true" />;
  return children;
}

export function AccountMenu() {
  const auth = useAuth();
  if (auth.status !== "signed-in") return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="text-slate-700">Signed in as <span className="font-semibold text-navy">{auth.account.username}</span></span>
      <button type="button" onClick={() => {
        endSession();
        window.location.replace("/login");
      }} className="min-h-11 rounded-md border border-slate-300 px-3 font-semibold text-navy hover:bg-slate-50">
        Log out
      </button>
    </div>
  );
}
