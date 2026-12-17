import { useMemo, useSyncExternalStore } from "react";
import { readHealthInformationSnapshot, subscribeToHealthInformationStorage } from "../components/use-health-information-storage";
import { useDiscrepancyReviews, useRecordAnalysis } from "../records/use-record-library";
import { buildNextVisit, buildVisitQuestions, readVisitPreparation, visitPrepStorageKey } from "./visit-prep-data";

/** The appointment and chosen questions from Doctor Visit Prep, for the Health Passport. */
export function useNextVisit(patientId: string) {
  const analysis = useRecordAnalysis(patientId);
  const { reviews } = useDiscrepancyReviews(patientId);
  const key = visitPrepStorageKey(patientId);
  const raw = useSyncExternalStore(subscribeToHealthInformationStorage, () => readHealthInformationSnapshot(key), () => null);
  return useMemo(() => {
    const preparation = readVisitPreparation(raw, patientId);
    return buildNextVisit(buildVisitQuestions(analysis, reviews, preparation), preparation);
  }, [analysis, reviews, raw, patientId]);
}
