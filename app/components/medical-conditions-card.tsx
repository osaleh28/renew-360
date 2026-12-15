"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Patient } from "@/src/types/patient";
import { HealthInformationCard } from "./health-information-card";
import { medicalConditionsStorageKey, readMedicalConditions } from "./medical-condition-storage";
import { listStatusText } from "./list-status";
import { ListStatusChoice, useListStatus } from "./list-status-choice";
import { useHealthInformationStorage } from "./use-health-information-storage";

const primaryButton =
  "min-h-11 rounded-lg bg-teal-800 px-3 py-1.5 text-sm font-semibold text-ink enabled:hover:bg-teal-900 disabled:opacity-50";
const textButton =
  "min-h-11 rounded-md px-2 text-sm font-semibold text-teal-800 hover:bg-teal-50";

type ConditionEditor = "add" | { index: number; name: string; snapshot: string | null };

function ConditionForm({
  initialValue,
  submitLabel,
  onSave,
  onCancel,
}: {
  initialValue: string;
  submitLabel: string;
  onSave: (condition: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initialValue);
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const condition = value.trim();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (condition) onSave(condition);
      }}
    >
      <label htmlFor={inputId} className="block text-sm font-medium text-navy">
        Condition name
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        autoComplete="off"
        required
        className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base text-navy"
      />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} disabled={!condition}>
          {submitLabel}
        </button>
        <button type="button" className={textButton} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function MedicalConditionsCard({
  patientId,
  medicalConditions = [],
}: Pick<Patient, "patientId" | "medicalConditions">) {
  const { snapshot, save } = useHealthInformationStorage(medicalConditionsStorageKey(patientId));
  const conditions = readMedicalConditions(snapshot, medicalConditions);
  const { status, setStatus } = useListStatus("medical-conditions", patientId);
  const [editor, setEditor] = useState<ConditionEditor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const editorTrigger = useRef<HTMLButtonElement | null>(null);

  function closeEditor() {
    setEditor(null);
    (editorTrigger.current ?? addButtonRef.current)?.focus();
  }

  function saveConditions(next: string[], expectedSnapshot: string | null) {
    const result = save(next, expectedSnapshot);
    if (result === "changed") {
      closeEditor();
      setError("Conditions changed in another tab. Review the list and try again.");
      return;
    }
    if (result === "unavailable") {
      setError("Changes could not be saved. Check that browser storage is available and try again.");
      return;
    }

    setEditor(null);
    addButtonRef.current?.focus();
    setError(null);
    // A condition added means "None" no longer applies.
    if (next.length && status === "none") setStatus(undefined);
  }

  function saveCondition(condition: string) {
    if (editor === "add") {
      saveConditions([...conditions, condition], snapshot);
    } else if (editor) {
      const next = conditions.map((item, index) =>
        index === editor.index ? condition : item,
      );
      saveConditions(next, editor.snapshot);
    }
  }

  function removeCondition(index: number) {
    if (window.confirm(`Remove “${conditions[index]}”?`)) {
      editorTrigger.current = null;
      saveConditions(conditions.filter((_, itemIndex) => itemIndex !== index), snapshot);
    }
  }

  return (
    <HealthInformationCard
      title="Medical Conditions"
      footer={
        <div className="mt-3 space-y-3">
          <ListStatusChoice
            label="Medical conditions"
            status={status}
            hasEntries={conditions.length > 0}
            onChange={(next) => {
              if (setStatus(next) === "unavailable") setError("Changes could not be saved. Check that browser storage is available and try again.");
            }}
          />
          <button
            ref={addButtonRef}
            type="button"
            className={primaryButton}
            aria-expanded={editor === "add"}
            onClick={(event) => {
              editorTrigger.current = event.currentTarget;
              setError(null);
              setEditor("add");
            }}
          >
            Add Condition
          </button>
          {editor && (
            <ConditionForm
              key={editor === "add" ? "add" : `edit-${editor.index}`}
              initialValue={editor === "add" ? "" : editor.name}
              submitLabel={editor === "add" ? "Save Condition" : "Save Changes"}
              onSave={saveCondition}
              onCancel={() => {
                closeEditor();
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
      {conditions.length ? (
        <ul className="mt-3 divide-y divide-slate-200">
          {conditions.map((condition, index) => (
            <li key={`${index}-${condition}`} className="py-2">
              <p className="text-sm leading-relaxed wrap-anywhere text-navy">{condition}</p>
              <div className="flex flex-wrap gap-x-1">
                <button
                  type="button"
                  className={textButton}
                  aria-label={`Edit ${condition}`}
                  aria-expanded={typeof editor === "object" && editor?.index === index}
                  onClick={(event) => {
                    editorTrigger.current = event.currentTarget;
                    setError(null);
                    setEditor({ index, name: condition, snapshot });
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className={textButton}
                  aria-label={`Remove ${condition}`}
                  onClick={() => removeCondition(index)}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : status ? (
        <p className="mt-3 text-sm leading-relaxed text-slate-600">{listStatusText(status, "No medical conditions")}</p>
      ) : null}
    </HealthInformationCard>
  );
}
