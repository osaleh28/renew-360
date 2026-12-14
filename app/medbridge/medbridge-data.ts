import type { Patient } from "../../src/types/patient";
import { readPatientHealthInformation } from "../continuity-passport/passport-data.ts";

/** What the person entered on Home. Discrepancies come from My Discrepancies, shown under From My Records. */
export function readHealthSummary(patient: Patient, readSnapshot: (key: string) => string | null) {
  return { healthInformation: readPatientHealthInformation(patient, readSnapshot) };
}

export type HealthSummaryData = ReturnType<typeof readHealthSummary>;
