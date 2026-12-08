"use client";

import { useEffect, useRef, useState } from "react";
import type { Patient } from "@/src/types/patient";
import { HealthInformationCard, HealthInformationField } from "./health-information-card";
import { useHealthInformationStorage } from "./use-health-information-storage";

const severities = ["Mild", "Moderate", "Severe", "Unknown"] as const;
type Severity = (typeof severities)[number];
type AllergyDetails = { allergen: string; reaction?: string; severity?: Severity };
type Allergy = AllergyDetails & { id: string };
type AllergyHistory = { unknown: boolean; entries: Allergy[] };
type AllergyEditor = "add" | { entry: Allergy; snapshot: string | null };

const primaryButton =
  "min-h-11 rounded-lg bg-teal-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-teal-900";
const textButton =
  "min-h-11 rounded-md px-2 text-sm font-semibold text-teal-800 hover:bg-teal-50";
const inputClass =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-navy";

function isSeverity(value: unknown): value is Severity {
  return severities.some((severity) => severity === value);
}

function isAllergy(value: unknown): value is Allergy {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" && entry.id.length > 0 &&
    typeof entry.allergen === "string" && entry.allergen.trim().length > 0 &&
    (entry.reaction === undefined || typeof entry.reaction === "string") &&
    (entry.severity === undefined || isSeverity(entry.severity))
  );
}

function readHistory(snapshot: string | null, initialAllergies: readonly string[]): AllergyHistory {
  if (snapshot !== null) {
    try {
      const parsed: unknown = JSON.parse(snapshot);
      if (typeof parsed === "object" && parsed !== null && "unknown" in parsed && "entries" in parsed) {
        const { unknown, entries } = parsed;
        if (typeof unknown === "boolean" && Array.isArray(entries) && entries.every(isAllergy)) {
          return { unknown, entries };
        }
      }
    } catch {
      // Fall back to the demo data if the browser data is unreadable.
    }
  }

  return {
    unknown: false,
    entries: initialAllergies.map((allergen, index) => ({ id: `demo-${index}`, allergen })),
  };
}

function AllergyForm({ entry, onSave, onCancel }: {
  entry?: Allergy;
  onSave: (details: AllergyDetails) => void;
  onCancel: () => void;
}) {
  const allergenInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    allergenInput.current?.focus();
  }, []);

  return (
    <form
      autoComplete="off"
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const allergen = String(fields.get("allergen") ?? "").trim();
        if (!allergen) return;

        const severity = fields.get("severity");
        onSave({
          allergen,
          reaction: String(fields.get("reaction") ?? "").trim() || undefined,
          severity: isSeverity(severity) ? severity : undefined,
        });
      }}
    >
      <p className="text-sm text-slate-600">Enter fictional information only.</p>
      <HealthInformationField label="Allergen" required>
        <input
          ref={allergenInput}
          name="allergen"
          type="text"
          required
          pattern={".*\\S.*"}
          defaultValue={entry?.allergen}
          className={inputClass}
        />
      </HealthInformationField>
      <HealthInformationField label="Reaction">
        <input name="reaction" type="text" defaultValue={entry?.reaction} className={inputClass} />
      </HealthInformationField>
      <HealthInformationField label="Severity">
        <select name="severity" defaultValue={entry?.severity ?? ""} className={inputClass}>
          <option value="">Select severity</option>
          {severities.map((severity) => (
            <option key={severity} value={severity}>{severity}</option>
          ))}
        </select>
      </HealthInformationField>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton}>{entry ? "Save Changes" : "Save Allergy"}</button>
        <button type="button" className={textButton} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export function AllergiesCard({ patientId, allergies = [] }: Pick<Patient, "patientId" | "allergies">) {
  const { snapshot, save } = useHealthInformationStorage(`renew360:allergies:${patientId}`);
  const history = readHistory(snapshot, allergies);
  const [editor, setEditor] = useState<AllergyEditor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const editorTrigger = useRef<HTMLButtonElement | null>(null);

  function closeEditor(trigger = addButton.current) {
    setEditor(null);
    (trigger?.isConnected ? trigger : addButton.current)?.focus();
  }

  function persist(next: AllergyHistory, expectedSnapshot = snapshot) {
    const result = save(next, expectedSnapshot);
    if (result === "unavailable") {
      setError("Changes could not be saved. Check that browser storage is available and try again.");
    } else if (result === "changed") {
      closeEditor();
      setError("Allergy information changed in another tab. Review the card and try again.");
    } else {
      setError(null);
    }
    return result === "saved";
  }

  function setUnknown(unknown: boolean) {
    const next = { ...history, unknown };
    if (persist(next) && editor && editor !== "add" && editor.snapshot === snapshot) {
      setEditor({ ...editor, snapshot: JSON.stringify(next) });
    }
  }

  function saveAllergy(details: AllergyDetails) {
    if (!editor) return;
    const expectedSnapshot = editor === "add" ? snapshot : editor.snapshot;
    const id = editor === "add" ? crypto.getRandomValues(new Uint32Array(4)).join("-") : editor.entry.id;
    const entry = { ...details, id };
    const entries = editor === "add"
      ? [...history.entries, entry]
      : history.entries.map((item) => (item.id === id ? entry : item));

    if (persist({ ...history, entries }, expectedSnapshot)) closeEditor();
  }

  function deleteAllergy(entry: Allergy) {
    if (!window.confirm(`Delete “${entry.allergen}”?`)) return;
    const entries = history.entries.filter(({ id }) => id !== entry.id);
    if (persist({ ...history, entries })) closeEditor();
  }

  return (
    <HealthInformationCard
      title="Allergies"
      footer={
        <div className="mt-3 space-y-3">
          <fieldset className="min-w-0">
            <legend className="text-sm font-semibold text-navy">Allergy history</legend>
            <label className="flex min-h-11 items-center gap-2 text-sm text-navy">
              <input
                type="checkbox"
                checked={history.unknown}
                onChange={(event) => setUnknown(event.currentTarget.checked)}
                className="size-4 shrink-0 accent-teal-800"
              />
              Not sure / Unknown
            </label>
          </fieldset>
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
            Add Allergy
          </button>
          {editor && (
            <AllergyForm
              key={editor === "add" ? "add" : editor.entry.id}
              entry={editor === "add" ? undefined : editor.entry}
              onSave={saveAllergy}
              onCancel={() => {
                closeEditor(editorTrigger.current);
                setError(null);
              }}
            />
          )}
          {error && <p role="alert" className="text-sm text-navy">{error}</p>}
        </div>
      }
    >
      {history.entries.length > 0 ? (
        <ul className="mt-3 divide-y divide-slate-200">
          {history.entries.map((entry) => (
            <li key={entry.id} className="space-y-1 py-2">
              <p className="text-sm font-semibold wrap-anywhere text-navy">{entry.allergen}</p>
              {(entry.reaction || entry.severity) && (
                <dl className="space-y-1 text-sm text-slate-600">
                  {entry.reaction && (
                    <div>
                      <dt className="font-medium">Reaction</dt>
                      <dd className="wrap-anywhere">{entry.reaction}</dd>
                    </div>
                  )}
                  {entry.severity && (
                    <div>
                      <dt className="font-medium">Severity</dt>
                      <dd>{entry.severity}</dd>
                    </div>
                  )}
                </dl>
              )}
              <div className="flex flex-wrap gap-x-1">
                <button
                  type="button"
                  className={textButton}
                  aria-label={`Edit ${entry.allergen}`}
                  aria-expanded={editor !== "add" && editor?.entry.id === entry.id}
                  onClick={(event) => {
                    editorTrigger.current = event.currentTarget;
                    setError(null);
                    setEditor({ entry, snapshot });
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className={textButton}
                  aria-label={`Delete ${entry.allergen}`}
                  onClick={() => deleteAllergy(entry)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : history.unknown ? (
        <p className="mt-3 text-sm leading-relaxed text-slate-600">Allergy history marked unknown.</p>
      ) : null}
    </HealthInformationCard>
  );
}
