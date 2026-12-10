import { useToday } from "../records/use-today.ts";
import { ageFrom, profileStorageKey, readPatientProfile, type PatientProfile } from "./profile-storage.ts";
import { useHealthInformationStorage } from "./use-health-information-storage.ts";

export function usePatientProfile(patientId: string) {
  const { snapshot, save } = useHealthInformationStorage(profileStorageKey(patientId));
  const profile = readPatientProfile(snapshot);
  const today = useToday();
  return {
    profile,
    age: ageFrom(profile.dateOfBirth, today),
    save: (next: PatientProfile) => save(next, snapshot),
  };
}
