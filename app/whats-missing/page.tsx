import type { Metadata } from "next";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { demoPatients } from "@/src/data/demo-patients";
import { WhatsMissingView } from "./whats-missing-view";

export const metadata: Metadata = {
  title: "What's Missing?",
};

export default function Page() {
  const [patient] = demoPatients;
  return (
    <DashboardShell view="whats-missing">
      <WhatsMissingView patient={patient} />
    </DashboardShell>
  );
}
