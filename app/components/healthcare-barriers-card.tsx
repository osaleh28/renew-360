"use client";

import { useEffect, useRef, useState } from "react";
import type { Patient } from "@/src/types/patient";
import { HealthInformationCard, HealthInformationField } from "./health-information-card";
import { useHealthInformationStorage } from "./use-health-information-storage";

const barrierTypes = [
  "Transportation",
  "Insurance coverage",
  "Medication access",
  "Appointment availability",
  "Financial difficulties",
  "Documentation or identification",
  "Difficulty understanding medical information",
  "Technology or internet access",
  "Other",
] as const;

type BarrierType = (typeof barrierTypes)[number];
type BarrierDetails = { type: BarrierType; description?: string; dateIdentified?: string };
type Barrier = BarrierDetails & { id: string };
type BarrierEditor = "add" | { entry: Barrier; snapshot: string | null };

const primaryButton =
  "min-h-11 rounded-lg bg-teal-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-teal-900";
const textButton =
  "min-h-11 rounded-md px-2 text-sm font-semibold text-teal-800 hover:bg-teal-50";
const inputClass =
  "min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-navy";

function isBarrierType(value: unknown): value is BarrierType {
  return barrierTypes.some((type) => type === value);
}

function isBarrier(value: unknown): value is Barrier {
  if (typeof value !== "object" || value === null) return false;

  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" && entry.id.length > 0 &&
    isBarrierType(entry.type) &&
    (entry.description === undefined || typeof entry.description === "string") &&
    (entry.dateIdentified === undefined || typeof entry.dateIdentified === "string")
  );
}

function readBarriers(snapshot: string | null, demoBarriers: readonly string[]): Barrier[] {
  if (snapshot !== null) {
    try {
      const parsed: unknown = JSON.parse(snapshot);
      if (Array.isArray(parsed) && parsed.every(isBarrier)) return parsed;
    } catch {
      // Unreadable browser data falls back to the demo profile.
    }
  }

  return demoBarriers.map((barrier, index) => (
    isBarrierType(barrier)
      ? { id: `demo-${index}`, type: barrier }
      : { id: `demo-${index}`, type: "Other", description: barrier }
  ));
}

function BarrierForm({ entry, onSave, onCancel }: {
  entry?: Barrier;
  onSave: (details: BarrierDetails) => void;
  onCancel: () => void;
}) {
  const typeInput = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    typeInput.current?.focus();
  }, []);

  return (
    <form
      autoComplete="off"
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const type = fields.get("type");
        if (!isBarrierType(type)) return;

        onSave({
          type,
          description: String(fields.get("description") ?? "").trim() || undefined,
          dateIdentified: String(fields.get("dateIdentified") ?? "") || undefined,
        });
      }}
    >
      <p className="text-sm text-slate-600">Enter fictional information only.</p>
      <HealthInformationField label="Barrier type" required>
        <select ref={typeInput} name="type" required defaultValue={entry?.type ?? ""} className={inputClass}>
          <option value="">Select barrier type</option>
          {barrierTypes.map((type) => (
            <option key={type} value={type}>{type}</option>
          ))}
        </select>
      </HealthInformationField>
      <HealthInformationField label="Description">
        <textarea name="description" rows={3} defaultValue={entry?.description} className={inputClass} />
      </HealthInformationField>
      <HealthInformationField label="Date identified">
        <input name="dateIdentified" type="date" defaultValue={entry?.dateIdentified} className={inputClass} />
      </HealthInformationField>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton}>
          {entry ? "Save Changes" : "Save Barrier"}
        </button>
        <button type="button" className={textButton} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

export function HealthcareBarriersCard({
  patientId,
  healthcareBarriers = [],
}: Pick<Patient, "patientId" | "healthcareBarriers">) {
  const { snapshot, save } = useHealthInformationStorage(`renew360:healthcare-barriers:${patientId}`);
  const entries = readBarriers(snapshot, healthcareBarriers);
  const [editor, setEditor] = useState<BarrierEditor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const editorTrigger = useRef<HTMLButtonElement | null>(null);

  function closeEditor(trigger = addButton.current) {
    setEditor(null);
    (trigger?.isConnected ? trigger : addButton.current)?.focus();
  }

  function saveBarriers(next: Barrier[], expectedSnapshot = snapshot) {
    const result = save(next, expectedSnapshot);
    if (result === "unavailable") {
      setError("Changes could not be saved. Check that browser storage is available and try again.");
      return;
    }

    closeEditor();
    setError(result === "changed" ? "Barriers changed in another tab. Review the card and try again." : null);
  }

  function saveBarrier(details: BarrierDetails) {
    if (!editor) return;

    if (editor === "add") {
      const id = crypto.getRandomValues(new Uint32Array(4)).join("-");
      saveBarriers([...entries, { ...details, id }]);
    } else {
      const { id } = editor.entry;
      saveBarriers(entries.map((item) => (item.id === id ? { ...details, id } : item)), editor.snapshot);
    }
  }

  function deleteBarrier(entry: Barrier) {
    if (window.confirm(`Delete this barrier: ${entry.type}?`)) {
      saveBarriers(entries.filter(({ id }) => id !== entry.id));
    }
  }

  return (
    <HealthInformationCard
      title="Healthcare Barriers"
      footer={
        <div className="mt-3 space-y-3">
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
            Add Barrier
          </button>
          {editor && (
            <BarrierForm
              key={editor === "add" ? "add" : editor.entry.id}
              entry={editor === "add" ? undefined : editor.entry}
              onSave={saveBarrier}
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
      {entries.length ? (
        <ul className="mt-3 divide-y divide-slate-200">
          {entries.map((entry) => (
            <li key={entry.id} className="space-y-1 py-2">
              <p className="text-sm font-semibold wrap-anywhere text-navy">{entry.type}</p>
              {entry.description && (
                <p className="text-sm wrap-anywhere whitespace-pre-wrap text-slate-600">{entry.description}</p>
              )}
              {entry.dateIdentified && (
                <p className="text-sm text-slate-600">
                  Date identified{" "}
                  <time dateTime={entry.dateIdentified}>
                    {entry.dateIdentified.replace(/^(\d{4,})-(\d{2})-(\d{2})$/, "$2-$3-$1")}
                  </time>
                </p>
              )}
              <div className="flex flex-wrap gap-x-1">
                <button
                  type="button"
                  className={textButton}
                  aria-label={`Edit ${entry.type} barrier`}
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
                  aria-label={`Delete ${entry.type} barrier`}
                  onClick={() => deleteBarrier(entry)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </HealthInformationCard>
  );
}
