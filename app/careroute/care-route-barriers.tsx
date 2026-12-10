"use client";

import { useState } from "react";
import type { Patient } from "../../src/types/patient";
import { getBarrierSituation, healthcareBarrierStorageKey, readBarriers, type Barrier } from "../components/healthcare-barrier-storage.ts";
import { readHealthInformationSnapshot, useHealthInformationStorage } from "../components/use-health-information-storage.ts";
import { buildHealthcareAccessPlan } from "./healthcare-access-plan.ts";
import { accessProgressKey, actionStatuses, isActionStatus, readActionStatus, type ActionStatus } from "./healthcare-access-progress.ts";
import { BarrierResources } from "./barrier-resources.tsx";

function BarrierHeading({ type, description, situation }: Barrier) {
  const useDescriptionAsTitle = type === "Other" && !!description?.trim();
  const selectedSituation = getBarrierSituation(type, situation);
  return (
    <>
      <h3 className="text-base font-semibold wrap-anywhere whitespace-pre-wrap text-navy">{useDescriptionAsTitle ? description : type}</h3>
      {selectedSituation && <p className="mt-1 text-sm text-slate-700">{selectedSituation.label}</p>}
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
  return { entries: readBarriers(snapshot, healthcareBarriers), snapshot };
}

export function CareRouteBarriers(patient: PatientBarriers) {
  const { entries } = useCareRouteBarrierEntries(patient);
  return <CareRouteBarrierList entries={entries} />;
}

type Guidance = { primary: string; alternative: string };

export function CareRouteActionStep({ guidance, status, barrierLabel, onChange }: {
  guidance: Guidance;
  status: ActionStatus;
  barrierLabel: string;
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
        <span>How did the first step go<span className="sr-only"> for {barrierLabel}</span>?</span>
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

function SavedActionStep({ guidance, patientId, barrier, barrierSnapshot }: {
  guidance: Guidance;
  patientId: string;
  barrier: Barrier;
  barrierSnapshot: string | null;
}) {
  const { snapshot, save } = useHealthInformationStorage(accessProgressKey(patientId, barrier.id));
  const [error, setError] = useState<string>();
  const barrierLabel = getBarrierSituation(barrier.type, barrier.situation)?.label || barrier.description?.trim() || barrier.type;

  return (
    <>
      <CareRouteActionStep guidance={guidance} status={readActionStatus(snapshot)} barrierLabel={barrierLabel} onChange={(status) => {
        if (readHealthInformationSnapshot(healthcareBarrierStorageKey(patientId)) !== barrierSnapshot) {
          setError("Saved barriers changed. Review the plan and try again.");
          return;
        }
        const result = save({ status }, snapshot);
        setError(result === "unavailable" ? "Could not save CareRoute progress in this browser."
          : result === "changed" ? "Progress changed in another tab. Review the saved selection and try again."
            : undefined);
      }} />
      {error && <p role="alert" className="mt-2 text-sm text-slate-700">{error}</p>}
      <BarrierResources barrier={barrier} barrierLabel={barrierLabel} />
    </>
  );
}

export function CareRoutePlanList({ entries, patientId, barrierSnapshot }: {
  entries: readonly Barrier[];
  patientId: string;
  barrierSnapshot: string | null;
}) {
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
              patientId={patientId}
              barrier={barrier}
              barrierSnapshot={barrierSnapshot}
              guidance={guidance}
            />
          ) : <p className="mt-3 text-sm text-slate-700">No suggested step is available for this saved barrier.</p>}
        </li>
      ))}
    </ul>
  );
}

export function CareRouteAccessPlan(patient: PatientBarriers) {
  const { entries, snapshot } = useCareRouteBarrierEntries(patient);
  return <CareRoutePlanList patientId={patient.patientId} entries={entries} barrierSnapshot={snapshot} />;
}
