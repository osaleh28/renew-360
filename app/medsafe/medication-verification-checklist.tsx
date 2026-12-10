"use client";

import { useId, useState } from "react";
import { useHealthInformationStorage } from "../components/use-health-information-storage.ts";
import {
  medicationVerificationTasks, readMedicationVerification, updateMedicationVerification,
  type MedicationVerificationTask,
} from "./medication-verification.ts";

export function MedicationVerificationChecklist({ storageKey }: { storageKey: string }) {
  const { snapshot, save } = useHealthInformationStorage(storageKey);
  const [error, setError] = useState<string>();
  const noticeId = useId();
  const completed = readMedicationVerification(snapshot);

  function change(task: MedicationVerificationTask, checked: boolean) {
    const result = save(updateMedicationVerification(snapshot, task, checked), snapshot);
    setError(result === "unavailable" ? "Could not save checklist progress in this browser."
      : result === "changed" ? "Checklist progress changed in another tab. Review the saved tasks and try again."
        : undefined);
  }

  return (
    <details className="mt-5 border-t border-slate-200 pt-3">
      <summary className="min-h-11 cursor-pointer rounded-sm py-2 text-sm text-teal-900">
        <span className="font-bold">Medication Verification Checklist</span>
        <span role="status" className="mt-1 block text-xs font-medium text-slate-700">
          {completed.length} of {medicationVerificationTasks.length} tasks completed
        </span>
      </summary>
      <fieldset aria-describedby={noticeId} className="mt-2 min-w-0">
        <legend className="sr-only">Medication verification tasks</legend>
        <p id={noticeId} className="mb-2 text-sm text-slate-700">
          Checklist progress is user-reported. Clinical and prescription verification require a healthcare professional.
        </p>
        {medicationVerificationTasks.map(({ id, label }) => (
          <label key={id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm text-navy hover:bg-surface">
            <input
              type="checkbox"
              name={id}
              checked={completed.includes(id)}
              onChange={(event) => change(id, event.currentTarget.checked)}
              className="size-5 shrink-0 accent-teal-800"
            />
            <span>{label}</span>
          </label>
        ))}
        {error && <p role="alert" className="mt-2 text-sm text-slate-700">{error}</p>}
      </fieldset>
    </details>
  );
}
