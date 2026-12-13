import type { ReactNode } from "react";
import Link from "next/link";
import { navigationGroups, navigationItems, type NavigationView } from "../dashboard-content";
import { BrandLogo } from "./brand-logo";
import { AccountMenu, AuthGate } from "../auth/auth-gate";
import { ClearSavedDataSection, DemoDataBoundary } from "./demo-privacy-controls";
import { StethyAssistant } from "../stethy/stethy-assistant";
import { ProfileFromAccount } from "./profile-from-account";

const viewTitles = {
  ...Object.fromEntries(navigationItems.map(({ view, title }) => [view, title])) as Record<NavigationView, string>,
  "patient-profile": "Patient Profile",
  medsafe: "MedSafe",
};

type DashboardView = keyof typeof viewTitles;

function Brand({ idPrefix }: { idPrefix: string }) {
  return (
    <div className="flex min-h-11 w-fit items-center">
      <BrandLogo idPrefix={idPrefix} />
    </div>
  );
}

function NavigationLink({ href, current = false, children }: {
  href: string;
  current?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      data-stethy-target={href}
      aria-current={current ? "page" : undefined}
      className={`flex min-h-11 items-center gap-3 rounded-lg border px-3.5 text-sm font-semibold text-white ${
        current ? "border-teal-300/25 bg-teal-300/12" : "border-transparent hover:bg-white/10"
      }`}
    >
      {current && <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-teal-300" />}
      {children}
    </Link>
  );
}

function DashboardNavigation({ view }: { view: DashboardView }) {
  return (
    <nav aria-label="Main navigation" className="grid gap-4">
      {navigationGroups.map(({ label, items }, index) => (
        <div key={label ?? index} className="grid gap-1">
          {label && <p className="px-3.5 pb-1 text-[0.68rem] font-bold tracking-[0.18em] text-slate-500 uppercase">{label}</p>}
          {items.map(({ href, view: step, title }) => (
            <NavigationLink key={href} href={href} current={view === step}>{title}</NavigationLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

export function DashboardShell({
  children,
  view = "dashboard",
}: {
  children: ReactNode;
  view?: DashboardView;
}) {
  return (
    <AuthGate>
    <ProfileFromAccount />
    <div data-dashboard-view={view} className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#main-content"
        data-dashboard-chrome
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-10 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:text-navy"
      >
        Skip to content
      </a>

      <aside data-dashboard-chrome className="sticky top-0 hidden h-dvh overflow-y-auto bg-ink px-5 py-7 text-white lg:block">
        <div className="mb-7 border-b border-white/12 px-2 pb-7">
          <Brand idPrefix="sidebar-logo" />
        </div>
        <DashboardNavigation view={view} />
      </aside>

      <header data-dashboard-chrome className="relative bg-ink px-4 py-4 text-white sm:px-7 lg:hidden">
        <div className="absolute top-4 left-4 sm:left-7">
          <Brand idPrefix="header-logo" />
        </div>
        <details className="group">
          <summary className="ml-auto flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-lg border border-white/25 px-3 text-sm font-medium group-open:bg-white/10 [&::-webkit-details-marker]:hidden">
            Menu
            <span
              aria-hidden="true"
              className="mb-1 size-2 rotate-45 border-r-2 border-b-2 border-teal-300 group-open:mt-2 group-open:rotate-225"
            />
          </summary>
          <div className="mt-4 border-t border-white/12 pt-4">
            <DashboardNavigation view={view} />
          </div>
        </details>
      </header>

      <div className="min-w-0">
        <div data-dashboard-chrome className="border-b border-slate-200 bg-surface">
          <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-5 gap-y-2 px-4 py-3 sm:px-7 lg:px-10">
            <span className="text-sm font-semibold text-navy">
              {viewTitles[view]}
            </span>
            <AccountMenu />
          </div>
        </div>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-7xl px-4 py-6 sm:px-7 sm:py-9 lg:px-10 lg:py-12"
        >
          <DemoDataBoundary>{children}</DemoDataBoundary>
          {/* Outside the boundary, so the "cleared" message survives the reset it causes. */}
          {view === "dashboard" && <ClearSavedDataSection />}
        </main>
        <footer data-dashboard-chrome className="mx-auto max-w-7xl px-4 pb-8 text-xs text-slate-500 sm:px-7 lg:px-10">
          RENEW 360 is a demonstration, not a clinically validated or production-ready system. The sample
          records are fictional. Always confirm medical information with a healthcare professional.
        </footer>
      </div>
      <StethyAssistant view={view} />
    </div>
    </AuthGate>
  );
}
