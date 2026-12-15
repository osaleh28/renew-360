import type { Metadata } from "next";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { demoPatients } from "@/src/data/demo-patients";
import { MyHealthView } from "./my-health-view";

export const metadata: Metadata = {
  title: "My Health Timeline",
};

export default function Page() {
  const [patient] = demoPatients;
  return (
    <DashboardShell view="my-health">
      <MyHealthView patient={patient} />
    </DashboardShell>
  );
}
