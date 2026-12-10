import Link from "next/link";
import type { Patient } from "@/src/types/patient";

type PatientOverviewProps = {
  patient: Patient;
  variant?: "dashboard" | "profile";
};

export function PatientOverview({
  patient,
  variant = "dashboard",
}: PatientOverviewProps) {
  const Heading = variant === "profile" ? "h1" : "h3";

  return (
    <article className="flex flex-wrap items-end justify-between gap-6 rounded-2xl border border-slate-200 border-t-4 border-t-teal-600 bg-white p-5 shadow-sm sm:p-8">
      <div className="min-w-0">
        <p className="w-fit rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900">
          Fictional demonstration patient
        </p>
        <Heading className="mt-3 text-2xl font-bold tracking-tight wrap-anywhere text-navy sm:text-3xl">
          {patient.name}
        </Heading>
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
          {variant === "profile" && (
            <div>
              <dt className="text-sm font-medium text-slate-600">Patient ID</dt>
              <dd className="mt-0.5 font-semibold wrap-anywhere text-navy">
                {patient.patientId}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-sm font-medium text-slate-600">Age</dt>
            <dd className="mt-0.5 font-semibold text-navy">{patient.age}</dd>
          </div>
        </dl>
      </div>

      {variant === "dashboard" && (
        <Link
          href={`/patients/${encodeURIComponent(patient.patientId)}`}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-teal-700 px-4 py-2 text-center text-sm font-semibold text-teal-900 transition-colors hover:bg-teal-50 sm:w-auto"
        >
          View Patient Profile
        </Link>
      )}
    </article>
  );
}
