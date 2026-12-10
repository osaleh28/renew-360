import type { Metadata } from "next";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { demoPatients } from "@/src/data/demo-patients";
import { ReentryPlanView } from "./reentry-plan-view";

export const metadata: Metadata = {
  title: "My Reentry Plan",
};

export default function Page() {
  const [patient] = demoPatients;
  return (
    <DashboardShell view="reentry-plan">
      <ReentryPlanView patient={patient} />
    </DashboardShell>
  );
}
