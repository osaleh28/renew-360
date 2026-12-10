import Link from "next/link";
import { demoPatients } from "@/src/data/demo-patients";
import { DashboardShell } from "./components/dashboard-shell";
import { DashboardComparisonOverview } from "./components/dashboard-comparison-overview";
import { HealthInformation } from "./components/health-information";
import { primarySections, productName, productTagline } from "./dashboard-content";
import { ReentryReadinessCard } from "./readiness/reentry-readiness-card";

const [, comparison, ...nextSteps] = primarySections;

export default function Home() {
  const [demoPatient] = demoPatients;

  return (
    <DashboardShell>
      <div className="space-y-8 sm:space-y-10">
        <section aria-labelledby="dashboard-heading">
          <h1 id="dashboard-heading" className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">
            {productName}
          </h1>
          <p className="mt-1 text-base text-slate-700 sm:mt-2 sm:text-lg">{productTagline}</p>
          <p className="mt-2 text-sm font-semibold text-teal-900 sm:text-base">
            <span className="sr-only">Compare. Verify. Resolve.</span>
            <span aria-hidden="true">Compare → Verify → Resolve</span>
          </p>

          <ul aria-label="Dashboard actions" className="mt-5 grid gap-3 sm:mt-6 sm:grid-cols-2 xl:grid-cols-[1.25fr_1fr_1fr]">
            <li className="min-w-0 sm:col-span-2 xl:col-span-1">
              <Link href={comparison.href} aria-labelledby="start-comparing" aria-describedby="comparison-intro"
                className="welcome-panel group flex h-full min-w-0 flex-col items-start rounded-2xl bg-ink p-5 text-white shadow-sm transition-shadow hover:shadow-md sm:p-6">
                <h2 id="start-comparing" className="inline-flex min-h-11 items-center gap-3 rounded-lg bg-teal-300 px-3 py-2 text-lg leading-snug font-bold text-ink group-hover:bg-teal-950 sm:px-4">
                  Compare Medical Records <span aria-hidden="true">&rarr;</span>
                </h2>
                <p id="comparison-intro" className="mt-2 text-sm leading-relaxed text-slate-700 sm:text-base">
                  Compare two records for differences to review.
                </p>
              </Link>
            </li>
            {nextSteps.map(({ view, href, title, description }) => (
              <li key={href} className="min-w-0">
                <Link href={href} aria-labelledby={`journey-${view}`} aria-describedby={`journey-${view}-description`}
                  className="group flex h-full min-w-0 items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-sm transition-colors hover:border-teal-600 hover:bg-teal-50 sm:p-6">
                  <div className="min-w-0">
                    <h2 id={`journey-${view}`} className="text-xl font-bold tracking-tight text-navy">{title}</h2>
                    <p id={`journey-${view}-description`} className="mt-1 text-sm leading-relaxed text-slate-700 sm:mt-2 sm:text-base">{description}</p>
                  </div>
                  <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-teal-50 text-lg font-semibold text-teal-900 group-hover:bg-teal-100">&rarr;</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        {demoPatient && <ReentryReadinessCard patient={demoPatient} />}
        <DashboardComparisonOverview patientId={demoPatient?.patientId} />
        {demoPatient && <HealthInformation patient={demoPatient} />}
      </div>
    </DashboardShell>
  );
}
