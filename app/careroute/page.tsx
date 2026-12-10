import type { Metadata } from "next";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { demoPatients } from "@/src/data/demo-patients";
import { readNearbyHealthcareConfig } from "@/src/lib/google-places";
import { CareRouteWorkflow } from "./care-route-workflow";
import { ComparisonNextSteps } from "./comparison-next-steps";
import { ResourceFinder } from "./nearby-healthcare-search";

export const metadata: Metadata = {
  title: "CareRoute — My Next Steps",
};

export default function CareRoutePage() {
  const [patient] = demoPatients;

  return (
    <DashboardShell view="careroute">
      <div className="space-y-6 sm:space-y-8">
        <header>
          <h1 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">CareRoute — My Next Steps</h1>
          {patient && <p className="mt-2 text-sm text-slate-600">{patient.name} · Patient ID {patient.patientId}</p>}
        </header>
        <ComparisonNextSteps patient={patient} />
        <CareRouteWorkflow patient={patient} />
        <ResourceFinder liveSearchEnabled={Boolean(readNearbyHealthcareConfig())} patientId={patient?.patientId} />
      </div>
    </DashboardShell>
  );
}
