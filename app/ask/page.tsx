import type { Metadata } from "next";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { demoPatients } from "@/src/data/demo-patients";
import { AskRenewView } from "./ask-renew-view";

export const metadata: Metadata = {
  title: "Ask RENEW",
};

export default function Page() {
  const [patient] = demoPatients;
  return (
    <DashboardShell view="ask">
      <AskRenewView patient={patient} />
    </DashboardShell>
  );
}
