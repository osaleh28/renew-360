"use client";

import { useSyncExternalStore } from "react";
import type { Patient } from "../../src/types/patient";
import { readHealthInformationSnapshot, subscribeToHealthInformationStorage } from "../components/use-health-information-storage.ts";
import { getMedicationContinuityPlan, type MedicationContinuityAction } from "./medication-continuity-plan.ts";

export function MedicationContinuityActions({ actions }: { actions: readonly MedicationContinuityAction[] }) {
  if (!actions.length) {
    return <p className="mt-4 rounded-xl border border-slate-200 bg-canvas p-4 text-sm text-slate-700">
      No actions are listed from saved supply inputs or medical-record differences.
    </p>;
  }

  return (
    <ul className="mt-4 grid gap-3 md:grid-cols-2">
      {actions.map((action) => (
        <li key={action.id} className="min-w-0 rounded-xl border border-slate-200 bg-canvas p-4">
          <h3 className="font-semibold wrap-anywhere text-navy">{action.medicationName ?? "Medication name unavailable"}</h3>
          <p className="mt-1 text-sm font-semibold text-navy">{action.concern}</p>
          <p className="mt-1 text-xs text-slate-700">
            {action.source === "patient-reported-supply" ? "Patient-reported supply information"
              : "Medical-record discrepancy · Unverified"}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">{action.nextStep}</p>
        </li>
      ))}
    </ul>
  );
}

export function MedicationContinuityActionPlan(patient: Pick<Patient, "patientId" | "medications">) {
  const snapshot = useSyncExternalStore(
    subscribeToHealthInformationStorage,
    // A serialized result stays stable between React snapshot reads when the actions are unchanged.
    () => JSON.stringify(getMedicationContinuityPlan(patient, readHealthInformationSnapshot)),
    () => "[]",
  );
  return <MedicationContinuityActions actions={JSON.parse(snapshot) as MedicationContinuityAction[]} />;
}
