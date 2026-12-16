import type { Metadata } from "next";
import { demoPatients } from "../../src/data/demo-patients";
import { DashboardShell } from "../components/dashboard-shell";
import { MedBridgeWorkflow } from "../medbridge/medbridge-workflow";
import "../medbridge/health-summary-print.css";

export const metadata: Metadata = {
  title: "Health Passport",
};

export default function MedBridgePage() {
  const [patient] = demoPatients;
  return (
    <DashboardShell view="medbridge">
      <MedBridgeWorkflow key={patient?.patientId} patient={patient} />
    </DashboardShell>
  );
}
