"use client";

import { useEffect, useRef, useState } from "react";
import type { Patient } from "@/src/types/patient";
import { HealthInformationCard, HealthInformationField } from "./health-information-card";
import {
  getMedications, medicationStorageKey, optionalMedicationFields as optionalFields,
  type Medication, type MedicationDetails,
} from "./medication-storage";
import { listStatusText } from "./list-status";
import { ListStatusChoice, useListStatus } from "./list-status-choice";
import { useHealthInformationStorage } from "./use-health-information-storage";
import { removeMedicationVerification } from "../medsafe/medication-verification";

type MedicationEditor = "add" | { medication: Medication; snapshot: string | null };

const primaryButton =
  "min-h-11 rounded-lg bg-teal-800 px-3 py-1.5 text-sm font-semibold text-ink hover:bg-teal-900";
const textButton =
  "min-h-11 rounded-md px-2 text-sm font-semibold text-teal-800 hover:bg-teal-50";
const inputClass =
  "min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-navy";

function MedicationForm({
  medication,
  onSave,
  onCancel,
}: {
  medication?: Medication;
  onSave: (details: MedicationDetails) => void;
  onCancel: () => void;
}) {
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  return (
    <form
      autoComplete="off"
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const name = String(fields.get("name") ?? "").trim();
        if (!name) return;

        onSave({
          name,
          strength: String(fields.get("strength") ?? "").trim() || undefined,
          frequency: String(fields.get("frequency") ?? "").trim() || undefined,
          notes: String(fields.get("notes") ?? "").trim() || undefined,
        });
      }}
    >
      <HealthInformationField label="Medication name" required>
        <input
          ref={nameRef}
          name="name"
          type="text"
          required
          pattern={".*\\S.*"}
          defaultValue={medication?.name}
          className={inputClass}
        />
      </HealthInformationField>
      {optionalFields.map(({ name, label }) => (
        <HealthInformationField key={name} label={label}>
          {name === "notes" ? (
            <textarea name={name} rows={3} defaultValue={medication?.notes} className={inputClass} />
          ) : (
            <input name={name} type="text" defaultValue={medication?.[name]} className={inputClass} />
          )}
        </HealthInformationField>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton}>
          {medication ? "Save Changes" : "Save Medication"}
        </button>
        <button type="button" className={textButton} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function MedicationsCard({
  patientId,
  medications = [],
}: Pick<Patient, "patientId" | "medications">) {
  const { snapshot, save } = useHealthInformationStorage(medicationStorageKey(patientId));
  const entries = getMedications(snapshot, medications);
  const { status, setStatus } = useListStatus("medications", patientId);
  const [editor, setEditor] = useState<MedicationEditor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const editorTrigger = useRef<HTMLButtonElement | null>(null);

  function closeEditor(trigger = addButton.current) {
    setEditor(null);
    (trigger?.isConnected ? trigger : addButton.current)?.focus();
  }

  function saveEntries(next: Medication[], expectedSnapshot: string | null) {
    const result = save(next, expectedSnapshot);
    if (result === "unavailable") {
      setError("Changes could not be saved. Check that browser storage is available and try again.");
      return result;
    }

    closeEditor();
    setError(result === "changed" ? "Medications changed in another tab. Review the list and try again." : null);
    return result;
  }

  function saveMedication(details: MedicationDetails) {
    if (editor === "add") {
      const id = crypto.getRandomValues(new Uint32Array(4)).join("-");
      // A medication added means "None" no longer applies.
      if (saveEntries([...entries, { ...details, id }], snapshot) === "saved" && status === "none") setStatus(undefined);
    } else if (editor) {
      const { id } = editor.medication;
      saveEntries(
        entries.map((item) => (item.id === id ? { ...details, id } : item)),
        editor.snapshot,
      );
    }
  }

  function deleteMedication(medication: Medication) {
    if (!window.confirm("Delete “" + medication.name + "”?")) return;
    const result = saveEntries(entries.filter(({ id }) => id !== medication.id), snapshot);
    if (result !== "saved") return;

    try {
      removeMedicationVerification(window.localStorage, patientId, medication.id);
    } catch {
      setError("Medication deleted. Checklist progress could not be cleared from browser storage.");
    }
  }

  return (
    <HealthInformationCard
      title="Medications"
      footer={
        <div className="mt-3 space-y-3">
          <ListStatusChoice
            label="Medications"
            status={status}
            hasEntries={entries.length > 0}
            onChange={(next) => {
              if (setStatus(next) === "unavailable") setError("Changes could not be saved. Check that browser storage is available and try again.");
            }}
          />
          <button
            ref={addButton}
            type="button"
            aria-expanded={editor === "add"}
            className={primaryButton}
            onClick={(event) => {
              editorTrigger.current = event.currentTarget;
              setError(null);
              setEditor("add");
            }}
          >
            Add Medication
          </button>
          {editor && (
            <MedicationForm
              key={editor === "add" ? "add" : editor.medication.id}
              medication={editor === "add" ? undefined : editor.medication}
              onSave={saveMedication}
              onCancel={() => {
                closeEditor(editorTrigger.current);
                setError(null);
              }}
            />
          )}
          {error && (
            <p role="alert" className="text-sm text-navy">
              {error}
            </p>
          )}
        </div>
      }
    >
      {entries.length ? (
        <ul className="mt-3 divide-y divide-slate-200">
          {entries.map((medication) => (
            <li key={medication.id} className="space-y-1 py-2">
              <p className="text-sm font-semibold wrap-anywhere text-navy">{medication.name}</p>
              {optionalFields.some(({ name }) => medication[name]) && (
                <dl className="space-y-1 text-sm text-slate-600">
                  {optionalFields.map(({ name, label }) => (
                    medication[name] && (
                      <div key={name}>
                        <dt className="font-medium">{label}</dt>
                        <dd className="wrap-anywhere whitespace-pre-wrap">{medication[name]}</dd>
                      </div>
                    )
                  ))}
                </dl>
              )}
              <div className="flex flex-wrap gap-x-1">
                <button
                  type="button"
                  className={textButton}
                  aria-label={"Edit " + medication.name}
                  aria-expanded={editor !== "add" && editor?.medication.id === medication.id}
                  onClick={(event) => {
                    editorTrigger.current = event.currentTarget;
                    setError(null);
                    setEditor({ medication, snapshot });
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className={textButton}
                  aria-label={"Delete " + medication.name}
                  onClick={() => deleteMedication(medication)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : status ? (
        <p className="mt-3 text-sm leading-relaxed text-slate-600">{listStatusText(status, "No medications")}</p>
      ) : null}
    </HealthInformationCard>
  );
}
