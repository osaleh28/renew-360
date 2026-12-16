import type { Metadata } from "next";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { demoPatients } from "@/src/data/demo-patients";
import { DiscrepanciesView } from "../discrepancies/discrepancies-view";

export const metadata: Metadata = {
  title: "My Discrepancies",
};

export default function Page() {
  const [patient] = demoPatients;
  return (
    <DashboardShell view="discrepancies">
      <DiscrepanciesView patient={patient} />
    </DashboardShell>
  );
}
