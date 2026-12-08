import { demoPatients } from "@/src/data/demo-patients";
import { DashboardShell } from "./components/dashboard-shell";
import { HealthInformation } from "./components/health-information";
import { PatientOverview } from "./components/patient-overview";

export default function Home() {
  const [demoPatient] = demoPatients;

  return (
    <DashboardShell>
      <section
        aria-labelledby="dashboard-heading"
        className="welcome-panel relative isolate grid min-h-72 items-center overflow-hidden rounded-2xl bg-navy px-6 py-12 text-white shadow-sm sm:px-10 lg:min-h-88 lg:px-14"
      >
        <div className="welcome-art" aria-hidden="true">
          <span className="welcome-art-mark" />
        </div>
        <div className="relative max-w-xl">
          <div aria-hidden="true" className="mb-6 h-1 w-10 rounded-full bg-teal-300" />
          <h1
            id="dashboard-heading"
            className="text-3xl leading-tight font-bold tracking-tight sm:text-4xl xl:text-5xl"
          >
            My Health Dashboard
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-teal-50 sm:text-xl">
            Connecting the pieces of healthcare after incarceration.
          </p>
        </div>
      </section>
      {demoPatient && (
        <div className="mt-6 space-y-6 sm:mt-8 sm:space-y-8">
          <PatientOverview patient={demoPatient} />
          <HealthInformation patient={demoPatient} />
        </div>
      )}
    </DashboardShell>
  );
}
