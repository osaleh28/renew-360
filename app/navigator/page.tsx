import type { Metadata } from "next";
import { demoPatients } from "../../src/data/demo-patients";
import { DashboardShell } from "../components/dashboard-shell";
import { GuidedNavigator } from "./guided-navigator";

export const metadata: Metadata = {
  title: "RENEW Navigator",
};

export default function NavigatorPage() {
  const [patient] = demoPatients;
  return (
    <DashboardShell view="navigator">
      <div className="max-w-3xl space-y-5">
        <header className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">RENEW Navigator</h1>
          <p className="text-base leading-relaxed text-slate-700">Choose a topic and follow the questions. This rules-based guide uses information saved in this browser.</p>
          <p className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm font-medium text-teal-900">
            Fictional demonstration data only. This navigation tool does not provide medical advice.
          </p>
        </header>
        {patient ? <GuidedNavigator key={patient.patientId} patient={patient} />
          : <p className="text-sm text-slate-700">No fictional patient profile is available.</p>}
      </div>
    </DashboardShell>
  );
}
