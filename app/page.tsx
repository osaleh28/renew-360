import { demoPatients } from "@/src/data/demo-patients";
import { DashboardShell } from "./components/dashboard-shell";
import { HealthInformation } from "./components/health-information";
import { BrandTagline } from "./components/brand-tagline";
import { productName } from "./dashboard-content";
import { HomeOverview } from "./home-overview";

export default function Home() {
  const [demoPatient] = demoPatients;

  return (
    <DashboardShell>
      <div className="space-y-8 sm:space-y-10">
        <section aria-labelledby="dashboard-heading" className="welcome-panel rounded-2xl p-5 sm:p-6">
          <h1 id="dashboard-heading" className="text-center text-3xl font-bold tracking-tight text-navy sm:text-4xl">
            {productName}
          </h1>
          <BrandTagline className="mt-2 text-sm sm:text-base" />
          <p className="mt-3 text-center text-sm leading-relaxed text-pretty text-slate-700 sm:text-base">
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
