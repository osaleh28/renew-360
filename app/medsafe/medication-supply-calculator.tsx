"use client";

import { useId, useState } from "react";
import { useHealthInformationStorage } from "../components/use-health-information-storage.ts";
import { calculateMedicationSupply, readSupplyInputs, supplyInputMaxLength, type SupplyInputs } from "./medication-supply.ts";
import { getMedicationSupplyStatus } from "./medication-supply-status.ts";

const inputClass = "mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-base text-navy";

export function MedicationSupplyCalculator({ storageKey }: { storageKey: string }) {
  const { snapshot, save } = useHealthInformationStorage(storageKey);
  const [draft, setDraft] = useState<{ inputs: SupplyInputs; expectedSnapshot: string | null }>();
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string }>();
  const quantityId = useId();
  const dailyUseId = useId();
  const noticeId = useId();
  const inputs = draft?.inputs ?? readSupplyInputs(snapshot);
  const { invalidQuantity, invalidDailyUse, fullDays } = calculateMedicationSupply(inputs);
  const status = getMedicationSupplyStatus(fullDays);

  function edit(field: keyof SupplyInputs, value: string) {
    setFeedback(undefined);
    setDraft({ inputs: { ...inputs, [field]: value }, expectedSnapshot: draft ? draft.expectedSnapshot : snapshot });
  }

  return (
    <form
      className="mt-5 border-t border-slate-200 pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!draft || invalidQuantity || invalidDailyUse) return;

        const saved = save({ quantity: inputs.quantity.trim(), dailyUse: inputs.dailyUse.trim() }, draft.expectedSnapshot);
        if (saved === "unavailable") {
          setFeedback({ kind: "error", message: "Could not save supply inputs. Check that browser storage is available." });
          return;
        }
        setDraft(undefined);
        setFeedback(saved === "saved"
          ? { kind: "success", message: "Supply inputs saved in this browser." }
          : { kind: "error", message: "Supply inputs changed in another tab. Review the saved values and try again." });
      }}
    >
      <fieldset aria-describedby={noticeId} className="min-w-0">
        <legend className="text-sm font-bold text-navy">Days of Supply</legend>
        <p id={noticeId} className="mt-1 text-sm text-slate-700">
          Estimates use patient-reported, unverified inputs. Use these indicators for supply planning. Refill and prescription expiration dates are separate. Verify that a tablet can be split before splitting it.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor={quantityId} className="block text-sm font-medium text-navy">Tablets or capsules remaining</label>
            <input
              id={quantityId}
              type="text"
              name="supplyQuantity"
              inputMode="numeric"
              maxLength={supplyInputMaxLength}
              value={inputs.quantity}
              onChange={(event) => edit("quantity", event.currentTarget.value)}
              aria-invalid={invalidQuantity || undefined}
              aria-describedby={invalidQuantity ? quantityId + "-error" : undefined}
              className={inputClass}
            />
            {invalidQuantity && <p id={quantityId + "-error"} className="mt-1 text-xs text-red-800">Enter a whole number of zero or more.</p>}
          </div>
          <div className="min-w-0">
            <label htmlFor={dailyUseId} className="block text-sm font-medium text-navy">Tablets or capsules taken per day</label>
            <input
              id={dailyUseId}
              type="text"
              name="supplyDailyUse"
              inputMode="decimal"
              maxLength={supplyInputMaxLength}
              value={inputs.dailyUse}
              onChange={(event) => edit("dailyUse", event.currentTarget.value)}
              aria-invalid={invalidDailyUse || undefined}
              aria-describedby={invalidDailyUse ? dailyUseId + "-error" : undefined}
              className={inputClass}
            />
            {invalidDailyUse && <p id={dailyUseId + "-error"} className="mt-1 text-xs text-red-800">Enter a whole number or decimal greater than zero.</p>}
          </div>
        </div>
        <output aria-live="polite" aria-atomic="true" className={`mt-3 block min-w-0 rounded-lg border p-3 text-sm wrap-anywhere text-navy ${status.style}`}>
          <span className="flex items-center gap-2 font-bold">
            <span aria-hidden="true" className="inline-grid size-6 shrink-0 place-items-center rounded-full border border-current text-xs">
              {status.icon}
            </span>
            {status.label}
          </span>
          <span className="mt-1 block font-semibold">Estimated full days remaining: {fullDays === undefined ? "Not calculated" : fullDays.toString()}</span>
          <span className="mt-1 block leading-relaxed">{status.message}</span>
        </output>
        <button
          type="submit"
          disabled={!draft || invalidQuantity || invalidDailyUse}
          className="mt-3 min-h-11 rounded-lg border border-teal-800 px-3 text-sm font-semibold text-teal-900 enabled:hover:bg-teal-50 disabled:opacity-60"
        >
          Save supply inputs
        </button>
        {feedback && <p role={feedback.kind === "error" ? "alert" : "status"} className="mt-2 text-sm text-slate-700">{feedback.message}</p>}
      </fieldset>
    </form>
  );
}
