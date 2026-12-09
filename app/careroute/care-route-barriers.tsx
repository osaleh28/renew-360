"use client";

import { useState } from "react";
import type { Patient } from "../../src/types/patient";
import { healthcareBarrierStorageKey, readBarriers, type Barrier } from "../components/healthcare-barrier-storage.ts";
import { useHealthInformationStorage } from "../components/use-health-information-storage.ts";
import { buildHealthcareAccessPlan } from "./healthcare-access-plan.ts";
import { accessProgressKey, actionStatuses, isActionStatus, readActionStatus, type ActionStatus } from "./healthcare-access-progress.ts";

function BarrierHeading({ type, description }: Barrier) {
  const useDescriptionAsTitle = type === "Other" && !!description?.trim();
  return (
    <>
      <h3 className="text-base font-semibold wrap-anywhere whitespace-pre-wrap text-navy">{useDescriptionAsTitle ? description : type}</h3>
      {!useDescriptionAsTitle && description?.trim() && (
        <p className="mt-1 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-slate-700">{description}</p>
      )}
    </>
  );
}

export function CareRouteBarrierList({ entries }: { entries: readonly Barrier[] }) {
  if (!entries.length) {
    return (
      <p className="mt-4 rounded-xl border border-slate-200 bg-canvas p-4 text-sm text-slate-700">
        No healthcare barriers have been entered. You can add a barrier on the Dashboard.
      </p>
    );
  }

  return (
    <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
      {entries.map((entry) => (
        <li key={entry.id} className="min-w-0 rounded-xl border border-slate-200 bg-canvas p-4">
          <BarrierHeading {...entry} />
        </li>
      ))}
    </ul>
  );
}

type PatientBarriers = Pick<Patient, "patientId" | "healthcareBarriers">;

function useCareRouteBarrierEntries({ patientId, healthcareBarriers = [] }: PatientBarriers) {
  const { snapshot } = useHealthInformationStorage(healthcareBarrierStorageKey(patientId));
  return readBarriers(snapshot, healthcareBarriers);
}

export function CareRouteBarriers(patient: PatientBarriers) {
  return <CareRouteBarrierList entries={useCareRouteBarrierEntries(patient)} />;
}

type Guidance = { primary: string; alternative: string };

export function CareRouteActionStep({ guidance, status, onChange }: {
  guidance: Guidance;
  status: ActionStatus;
  onChange?: (status: ActionStatus) => void;
}) {
  return (
    <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-700">
      <div role="status">
        {status === "worked" ? <p>You reported that the first step worked.</p> : (
          <dl>
            <dt className="font-semibold text-navy">{status === "did-not-work" ? "Alternative step" : "Suggested first step"}</dt>
            <dd>{status === "did-not-work" ? guidance.alternative : guidance.primary}</dd>
          </dl>
        )}
      </div>
      <label className="grid gap-1 font-medium text-navy">
        How did the first step go?
        <select
          className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
          value={status}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (isActionStatus(value)) onChange?.(value);
          }}
        >
          {actionStatuses.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
    </div>
  );
}

function SavedActionStep({ guidance, storageKey }: { guidance: Guidance; storageKey: string }) {
  const { snapshot, save } = useHealthInformationStorage(storageKey);
  const [error, setError] = useState<string>();

  return (
    <>
      <CareRouteActionStep guidance={guidance} status={readActionStatus(snapshot)} onChange={(status) => {
        const result = save({ status }, snapshot);
        setError(result === "unavailable" ? "Could not save CareRoute progress in this browser."
          : result === "changed" ? "Progress changed in another tab. Review the saved selection and try again."
            : undefined);
      }} />
      {error && <p role="alert" className="mt-2 text-sm text-slate-700">{error}</p>}
    </>
  );
}

export function CareRoutePlanList({ entries, patientId }: { entries: readonly Barrier[]; patientId: string }) {
  if (!entries.length) {
    return <p className="mt-3 text-sm text-slate-700">Add a healthcare barrier on the Dashboard to see suggested next steps here.</p>;
  }

  return (
    <ul className="mt-4 grid gap-3 md:grid-cols-2">
      {buildHealthcareAccessPlan(entries).map(({ barrier, guidance }) => (
        <li key={barrier.id} className="min-w-0 rounded-xl border border-slate-200 bg-canvas p-4">
          <BarrierHeading {...barrier} />
          {guidance ? (
            <SavedActionStep
              key={accessProgressKey(patientId, barrier.id)}
              storageKey={accessProgressKey(patientId, barrier.id)}
              guidance={guidance}
            />
          ) : <p className="mt-3 text-sm text-slate-700">No suggested step is available for this saved barrier.</p>}
        </li>
      ))}
    </ul>
  );
}

export function CareRouteAccessPlan(patient: PatientBarriers) {
  return <CareRoutePlanList patientId={patient.patientId} entries={useCareRouteBarrierEntries(patient)} />;
}
