import type { Metadata } from "next";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { demoMedicalRecords } from "@/src/data/demo-medical-records";
import { demoPatients } from "@/src/data/demo-patients";
import { MedicalDocumentUpload } from "./medical-document-upload";

export const metadata: Metadata = {
  title: "Handoff Intelligence | RENEW 360",
};

const documentDateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

export default function HandoffIntelligencePage() {
  return (
    <DashboardShell view="handoff-intelligence">
      <div className="space-y-6 sm:space-y-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">
            Handoff Intelligence
          </h1>
          <p className="mt-3 w-fit rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-900">
            Synthetic Demo — Use Fictional Documents Only.
          </p>
        </div>

        <MedicalDocumentUpload demoPatientId={demoPatients[0]?.patientId} />

        <section
          aria-labelledby="demo-records-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8"
        >
          <h2 id="demo-records-heading" className="text-xl font-bold text-navy sm:text-2xl">
            Fictional Demonstration Records
          </h2>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {demoMedicalRecords.map((record) => (
              <li key={record.recordId} className="min-w-0 rounded-lg border border-slate-200 bg-canvas p-4">
                <h3 className="font-semibold wrap-anywhere text-navy">{record.documentTitle}</h3>
                <p className="mt-1 text-sm text-slate-600">{record.sourceOrganization}</p>
                <time dateTime={record.documentDate} className="mt-2 block text-sm text-slate-600">
                  {documentDateFormat.format(new Date(record.documentDate))}
                </time>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </DashboardShell>
  );
}
