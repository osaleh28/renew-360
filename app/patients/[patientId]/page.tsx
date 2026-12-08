import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { demoPatients } from "@/src/data/demo-patients";
import { DashboardShell } from "@/app/components/dashboard-shell";
import { PatientOverview } from "@/app/components/patient-overview";

export const metadata: Metadata = {
  title: "Patient Profile | RENEW 360",
};

export function generateStaticParams() {
  return demoPatients.map(({ patientId }) => ({ patientId }));
}

type PatientProfileProps = {
  params: Promise<{ patientId: string }>;
};

async function PatientProfileDetails({ params }: PatientProfileProps) {
  const { patientId } = await params;
  const patient = demoPatients.find((entry) => entry.patientId === patientId);

  if (!patient) {
    notFound();
  }

  return <PatientOverview patient={patient} variant="profile" />;
}

export default function PatientProfile({ params }: PatientProfileProps) {
  return (
    <DashboardShell view="patient-profile">
      <Link
        href="/"
        className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-semibold text-teal-800 hover:underline"
      >
        <span aria-hidden="true">&larr;</span>
        Back to Dashboard
      </Link>
      <Suspense
        fallback={
          <p role="status" className="min-h-52 rounded-2xl border border-slate-200 border-t-4 border-t-teal-600 bg-white p-5 text-sm text-slate-600 shadow-sm sm:p-8">
            Loading patient profile…
          </p>
        }
      >
        <PatientProfileDetails params={params} />
      </Suspense>
    </DashboardShell>
  );
}
