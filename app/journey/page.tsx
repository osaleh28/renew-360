import type { Metadata } from "next";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { demoPatients } from "@/src/data/demo-patients";
import { JourneyView } from "./journey-view";

export const metadata: Metadata = {
  title: "My Healthcare Journey",
};

export default function Page() {
  const [patient] = demoPatients;
  return (
    <DashboardShell view="journey">
      <JourneyView patient={patient} />
    </DashboardShell>
  );
}
