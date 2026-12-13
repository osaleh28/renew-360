"use client";

import { useEffect } from "react";
import { demoPatients } from "../../src/data/demo-patients";
import { useAuth } from "../auth/use-auth";
import { profileForAccount, profileStorageKey, readPatientProfile } from "./profile-storage";
import { notifyHealthInformationStorageChanged, subscribeToHealthInformationStorage } from "./use-health-information-storage";

/** Fills My Profile with the signed-in account's name and birth date, and again after Clear Saved Data. */
export function ProfileFromAccount() {
  const auth = useAuth();
  const account = auth.status === "signed-in" ? auth.account : undefined;

  useEffect(() => {
    if (!account) return;
    const fill = () => {
      let changed = false;
      try {
        for (const { patientId } of demoPatients) {
          const key = profileStorageKey(patientId);
          const next = profileForAccount(readPatientProfile(window.localStorage.getItem(key)), account);
          if (!next) continue;
          window.localStorage.setItem(key, JSON.stringify(next));
          changed = true;
        }
      } catch {
        return;
      }
      if (changed) notifyHealthInformationStorageChanged();
    };
    fill();
    return subscribeToHealthInformationStorage(fill);
  }, [account]);

  return null;
}
