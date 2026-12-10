import type { Metadata } from "next";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { demoPatients } from "@/src/data/demo-patients";
import { RecordsRequestView } from "./records-request-view";

export const metadata: Metadata = {
  title: "Records Request",
};

export default function Page() {
  const [patient] = demoPatients;
  return (
    <DashboardShell view="records-request">
      <RecordsRequestView patient={patient} />
    </DashboardShell>
  );
}
