import { useMemo, useSyncExternalStore } from "react";
import type { Patient } from "../../src/types/patient";
import { getMedications, medicationStorageKey } from "../components/medication-storage.ts";
import {
  readHealthInformationSnapshot, saveHealthInformationSnapshot, subscribeToHealthInformationStorage, useDemoResetVersion,
} from "../components/use-health-information-storage.ts";
import { calculateMedicationSupply, medicationSupplyStorageKey, readSupplyInputs } from "../medsafe/medication-supply.ts";
import { daysLeftStorageKey, isValidDaysLeft, normalizeMedicationName, readDaysLeft } from "./finding-to-fix.ts";

export type DaysLeftSource = { days: number; from: "medsafe" | "careroute" };

/** Days of supply MedSafe can estimate from saved inputs, keyed by normalized medication name. */
export function getMedSafeDaysLeft(
  { patientId, medications = [] }: Pick<Patient, "patientId" | "medications">,
  read: (key: string) => string | null,
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const { id, name } of getMedications(read(medicationStorageKey(patientId)), medications)) {
    const key = normalizeMedicationName(name);
    if (!key || key in result) continue;
    const { fullDays } = calculateMedicationSupply(readSupplyInputs(read(medicationSupplyStorageKey(patientId, id))));
    if (fullDays !== undefined && fullDays <= BigInt(Number.MAX_SAFE_INTEGER)) result[key] = Number(fullDays);
  }
  return result;
}

export function resolveDaysLeft(
  medicationName: string | undefined, medsafe: Record<string, number>, reported: Record<string, number>,
): DaysLeftSource | undefined {
  const key = medicationName && normalizeMedicationName(medicationName);
  if (!key) return undefined;
  if (key in medsafe) return { days: medsafe[key], from: "medsafe" };
  if (key in reported) return { days: reported[key], from: "careroute" };
}

export function useDaysLeft(patient?: Pick<Patient, "patientId" | "medications">) {
  const key = patient && daysLeftStorageKey(patient.patientId);
  const raw = useSyncExternalStore(subscribeToHealthInformationStorage,
    () => key ? readHealthInformationSnapshot(key) : null, () => null);
  const medsafeSnapshot = useSyncExternalStore(subscribeToHealthInformationStorage,
    () => patient ? JSON.stringify(getMedSafeDaysLeft(patient, readHealthInformationSnapshot)) : "{}", () => "{}");
  const resetVersion = useDemoResetVersion();
  const reported = useMemo(() => patient ? readDaysLeft(raw, patient.patientId) : {}, [raw, patient]);
  const medsafe = useMemo(() => JSON.parse(medsafeSnapshot) as Record<string, number>, [medsafeSnapshot]);

  function saveDaysLeft(medicationName: string, days: number | undefined) {
    const name = normalizeMedicationName(medicationName);
    if (!patient || !key || !name || (days !== undefined && !isValidDaysLeft(days))) return "unavailable";
    const next = { ...reported };
    if (days === undefined) delete next[name];
    else next[name] = days;
    return saveHealthInformationSnapshot(key, { version: 1, patientId: patient.patientId, days: next }, raw, resetVersion);
  }

  return { medsafe, reported, saveDaysLeft };
}
