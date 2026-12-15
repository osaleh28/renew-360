import { listStatusStorageKey, readListStatus, type ListStatus, type ListStatusKind } from "./list-status";
import { useHealthInformationStorage } from "./use-health-information-storage";

/** The saved "None" / "Not sure / Unknown" choice for a Home list. */
export function useListStatus(kind: ListStatusKind, patientId: string) {
  const { snapshot, save } = useHealthInformationStorage(listStatusStorageKey(kind, patientId));
  const status = readListStatus(snapshot);
  return {
    status,
    setStatus: (next: ListStatus | undefined) => next === status ? "saved" : save(next ? { status: next } : {}, snapshot),
  };
}

/** Two checkboxes, "None" then "Not sure / Unknown". Checking one clears the other. "None" waits until the list is empty. */
export function ListStatusChoice({ label, status, hasEntries, onChange }: {
  label: string;
  status: ListStatus | undefined;
  hasEntries: boolean;
  onChange: (status: ListStatus | undefined) => void;
}) {
  const box = (value: ListStatus, text: string, disabled = false) => (
    <label className={`flex min-h-11 items-center gap-2 text-sm ${disabled ? "text-slate-500" : "text-navy"}`}>
      <input
        type="checkbox"
        checked={status === value}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked ? value : undefined)}
        className="size-4 shrink-0 accent-teal-800"
      />
      {text}
    </label>
  );
  return (
    <fieldset className="min-w-0" aria-label={label}>
      {box("none", "None", hasEntries && status !== "none")}
      {box("unknown", "Not sure / Unknown")}
    </fieldset>
  );
}
