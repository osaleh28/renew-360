import type { Metadata } from "next";
import Link from "next/link";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { demoPatients } from "@/src/data/demo-patients";
import { CareRouteAccessPlan, CareRouteBarriers } from "./care-route-barriers";

export const metadata: Metadata = {
  title: "CareRoute | RENEW 360",
};

export default function CareRoutePage() {
  const [patient] = demoPatients;

  return (
    <DashboardShell view="careroute">
      <div className="space-y-6 sm:space-y-8">
        <header>
          <h1 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">CareRoute</h1>
          <p className="mt-2 text-base leading-relaxed text-slate-700">Keep track of what makes it harder to get healthcare after incarceration.</p>
          {patient && <p className="mt-2 text-sm text-slate-600">Fictional patient · {patient.name}</p>}
        </header>
        <section aria-labelledby="careroute-barriers-heading" className="rounded-2xl border border-slate-200 border-t-4 border-t-teal-600 bg-white p-5 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 id="careroute-barriers-heading" className="text-xl font-bold text-navy sm:text-2xl">Your Healthcare Barriers</h2>
            {patient && (
              <Link href="/#healthcare-barriers" className="inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-teal-800 hover:underline">
                Edit barriers on the Dashboard
              </Link>
            )}
          </div>
          {patient ? <CareRouteBarriers patientId={patient.patientId} healthcareBarriers={patient.healthcareBarriers} />
            : <p className="mt-3 text-sm text-slate-700">No fictional patient profile is available.</p>}
        </section>
        <section aria-labelledby="careroute-plan-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
          <h2 id="careroute-plan-heading" className="text-xl font-bold text-navy sm:text-2xl">Your Healthcare Access Plan</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">These are general suggestions. Ask each provider or program about eligibility and availability.</p>
          {patient ? <CareRouteAccessPlan patientId={patient.patientId} healthcareBarriers={patient.healthcareBarriers} />
            : <p className="mt-3 text-sm text-slate-700">No fictional patient profile is available.</p>}
        </section>
      </div>
    </DashboardShell>
  );
}
