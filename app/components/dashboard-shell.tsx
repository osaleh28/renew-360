import type { ReactNode } from "react";
import Link from "next/link";
import { additionalTools, primarySections, productName } from "../dashboard-content";
import { ClearDemoDataButton, DemoDataBoundary } from "./demo-privacy-controls";

const [dashboard, comparison, careRoute, healthPassport] = primarySections;

const viewTitles = {
  dashboard: dashboard.title,
  "patient-profile": "Patient Profile",
  "handoff-intelligence": comparison.title,
  medsafe: "MedSafe",
  careroute: careRoute.title,
  navigator: "RENEW Navigator",
  medbridge: healthPassport.title,
};

type DashboardView = keyof typeof viewTitles;

function Brand() {
  return (
    <div className="flex min-h-11 w-fit items-center gap-3">
      <span className="brand-mark" aria-hidden="true" />
      <span className="text-xl font-bold tracking-tight">{productName}</span>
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
  const manageHref = view === "dashboard" ? "#health-information-heading" : "/#health-information-heading";
  return (
    <>
      <nav aria-label="Main navigation" className="grid gap-1">
        {primarySections.map(({ href, view: step, title }) => (
          <NavigationLink key={href} href={href} current={view === step}>{title}</NavigationLink>
        ))}
      </nav>
      <details open={view === "medsafe" || view === "navigator" || view === "patient-profile"}
        className="mt-4 border-t border-white/15 pt-3">
        <summary className="min-h-11 cursor-pointer rounded-lg px-3.5 py-3 text-sm font-semibold text-slate-200 hover:bg-white/10">
          Additional Tools
        </summary>
        <nav aria-label="Additional tools" className="grid gap-1">
          {additionalTools.map(({ href, view: tool, title }) => (
            <NavigationLink key={href} href={href} current={view === tool}>{title}</NavigationLink>
          ))}
          <NavigationLink href={manageHref}>Manage My Information</NavigationLink>
        </nav>
      </details>
    </>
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
    <div data-dashboard-view={view} className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#main-content"
        data-dashboard-chrome
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-10 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-navy"
      >
        Skip to content
      </a>

      <aside data-dashboard-chrome className="sticky top-0 hidden h-dvh overflow-y-auto bg-navy px-5 py-7 text-white lg:block">
        <div className="mb-7 border-b border-white/12 px-2 pb-7">
          <Brand />
        </div>
        <DashboardNavigation view={view} />
      </aside>

      <header data-dashboard-chrome className="relative bg-navy px-4 py-4 text-white sm:px-7 lg:hidden">
        <div className="absolute top-4 left-4 sm:left-7">
          <Brand />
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
        <div data-dashboard-chrome className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-5 gap-y-2 px-4 py-3 sm:px-7 lg:px-10">
            <span className="text-sm font-semibold text-navy">
              {viewTitles[view]}
            </span>
            <p className="inline-flex max-w-full items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs leading-4 font-semibold text-teal-900">
              <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-teal-700" />
              Synthetic Demo — Not for Clinical Use.
            </p>
            <ClearDemoDataButton />
          </div>
        </div>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-7xl px-4 py-6 sm:px-7 sm:py-9 lg:px-10 lg:py-12"
        >
          <DemoDataBoundary>{children}</DemoDataBoundary>
        </main>
      </div>
    </div>
  );
}
