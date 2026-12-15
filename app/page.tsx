import { demoPatients } from "@/src/data/demo-patients";
import { DashboardShell } from "./components/dashboard-shell";
import { HealthInformation } from "./components/health-information";
import { BrandTagline } from "./components/brand-tagline";
import { productName } from "./dashboard-content";
import { HomeQuickActions, HomeRecordsGlance } from "./home-overview";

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
          <p className="mt-3 text-center text-base leading-relaxed font-medium text-slate-700 sm:text-lg">
            <span className="block">All Your Medical Records. One Place.</span>
            <span className="block">See What Changed. Know What to Ask.</span>
          </p>
        </section>
        {demoPatient && <HomeRecordsGlance patient={demoPatient} />}
        {demoPatient && <HealthInformation patient={demoPatient} />}
        <HomeQuickActions />
      </div>
    </DashboardShell>
  );
}
