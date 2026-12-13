import { demoPatients } from "@/src/data/demo-patients";
import { DashboardShell } from "./components/dashboard-shell";
import { HealthInformation } from "./components/health-information";
import { productName, productTagline } from "./dashboard-content";
import { HomeOverview } from "./home-overview";

export default function Home() {
  const [demoPatient] = demoPatients;

  return (
    <DashboardShell>
      <div className="space-y-8 sm:space-y-10">
        <section aria-labelledby="dashboard-heading" className="welcome-panel rounded-2xl bg-ink p-5 sm:p-6">
          <h1 id="dashboard-heading" className="text-center text-3xl font-bold tracking-tight text-navy sm:text-4xl">
            {productName}
          </h1>
          <p className="mt-2 text-center text-sm font-semibold tracking-[0.14em] text-slate-700 uppercase sm:text-base">{productTagline}</p>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-700 sm:text-base">
            Your medical records from different clinics, facilities, and times in your life, organized in one place, so you can see what changed,
            what disagrees, and what to ask your care team.
          </p>
        </section>
        {demoPatient && <HomeOverview patient={demoPatient} />}
        {demoPatient && <HealthInformation patient={demoPatient} />}
      </div>
    </DashboardShell>
  );
}
