import type { Patient } from "@/src/types/patient";
import { AllergiesCard } from "./allergies-card";
import { HealthcareBarriersCard } from "./healthcare-barriers-card";
import { MedicalConditionsCard } from "./medical-conditions-card";
import { MedicationsCard } from "./medications-card";
import { PatientOverview } from "./patient-overview";

export function HealthInformation({ patient }: { patient: Patient }) {
  return (
    <section aria-labelledby="health-information-heading">
      <h2
        id="health-information-heading"
        className="scroll-mt-4 text-xl font-bold tracking-tight text-navy sm:text-2xl"
      >
        Manage My Information
      </h2>
      <div className="mt-3"><PatientOverview patient={patient} /></div>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MedicalConditionsCard
          key={patient.patientId}
          patientId={patient.patientId}
          medicalConditions={patient.medicalConditions}
        />
        <MedicationsCard
          key={`medications-${patient.patientId}`}
          patientId={patient.patientId}
          medications={patient.medications}
        />
        <AllergiesCard
          key={`allergies-${patient.patientId}`}
          patientId={patient.patientId}
          allergies={patient.allergies}
        />
        <HealthcareBarriersCard
          key={`barriers-${patient.patientId}`}
          patientId={patient.patientId}
          healthcareBarriers={patient.healthcareBarriers}
        />
      </div>
    </section>
  );
}
