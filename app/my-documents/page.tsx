import type { Metadata } from "next";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { demoPatients } from "@/src/data/demo-patients";
import { RecordLibraryPanel } from "../records/record-library-panel";
import { MedicalDocumentUpload } from "../handoff-intelligence/medical-document-upload";

export const metadata: Metadata = {
  title: "My Documents",
};

export default function HandoffIntelligencePage() {
  return (
    <DashboardShell view="handoff-intelligence">
      <div className="space-y-6 sm:space-y-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">
            My Documents
          </h1>
          <p className="mt-2 max-w-3xl text-base leading-relaxed text-slate-700">
            Upload discharge papers, visit notes, medication lists, and lab reports. RENEW reads each one, adds it to your records, and
            checks all of them against each other. What disagrees shows up in My Discrepancies.
          </p>
        </div>

        <MedicalDocumentUpload demoPatientId={demoPatients[0]?.patientId} />

        {demoPatients[0] && <RecordLibraryPanel patientId={demoPatients[0].patientId} />}
      </div>
    </DashboardShell>
  );
}
