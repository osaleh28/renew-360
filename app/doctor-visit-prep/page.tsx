import type { Metadata } from "next";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { demoPatients } from "@/src/data/demo-patients";
import { VisitPrepView } from "../visit-prep/visit-prep-view";

export const metadata: Metadata = {
  title: "Doctor Visit Prep",
};

export default function Page() {
  const [patient] = demoPatients;
  return (
    <DashboardShell view="visit-prep">
      <VisitPrepView patient={patient} />
    </DashboardShell>
  );
}
