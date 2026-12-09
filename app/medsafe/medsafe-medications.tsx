"use client";

import type { Patient } from "../../src/types/patient";
import { getMedications, medicationStorageKey, type Medication } from "../components/medication-storage.ts";
import { useHealthInformationStorage } from "../components/use-health-information-storage.ts";
import { medicationSupplyStorageKey } from "./medication-supply.ts";
import { MedicationSupplyCalculator } from "./medication-supply-calculator.tsx";
import { medicationVerificationStorageKey } from "./medication-verification.ts";
import { MedicationVerificationChecklist } from "./medication-verification-checklist.tsx";

function MedicationField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-slate-700">{label}</dt>
      <dd className="mt-1 text-sm wrap-anywhere whitespace-pre-wrap text-navy">{value}</dd>
    </div>
  );
}

export function MedicationList({ patientId, entries }: { patientId: string; entries: readonly Medication[] }) {
  if (!entries.length) {
    return (
      <p className="mt-4 rounded-xl border border-slate-200 bg-canvas p-4 text-sm text-slate-700">
        No medications have been entered. Add a fictional medication in My Health Information on the Dashboard to see it here.
      </p>
    );
  }

  return (
    <ul className="mt-4 grid gap-4 md:grid-cols-2">
      {entries.map((medication) => {
        const supplyKey = medicationSupplyStorageKey(patientId, medication.id);
        const verificationKey = medicationVerificationStorageKey(patientId, medication.id);
        return (
          <li key={medication.id} className="min-w-0 rounded-xl border border-slate-200 bg-canvas p-4 sm:p-5">
            <h3 className="text-base font-bold wrap-anywhere text-navy">{medication.name}</h3>
            <dl className="mt-4 grid grid-cols-2 gap-4">
              {medication.strength?.trim() && <MedicationField label="Strength" value={medication.strength} />}
              <MedicationField label="Dose" value="Not entered" />
              <MedicationField label="Frequency" value={medication.frequency?.trim() ? medication.frequency : "Not entered"} />
              <MedicationField label="Verification status" value="Requires verification" />
            </dl>
            <MedicationSupplyCalculator key={supplyKey} storageKey={supplyKey} />
            <MedicationVerificationChecklist key={verificationKey} storageKey={verificationKey} />
          </li>
        );
      })}
    </ul>
  );
}

export function MedSafeMedications({ patientId, medications = [] }: Pick<Patient, "patientId" | "medications">) {
  const { snapshot } = useHealthInformationStorage(medicationStorageKey(patientId));
  return <MedicationList patientId={patientId} entries={getMedications(snapshot, medications)} />;
}
