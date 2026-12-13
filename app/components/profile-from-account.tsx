"use client";

import { useEffect } from "react";
import { demoPatients } from "../../src/data/demo-patients";
import { switchDataTo } from "../auth/account-data";
import { useAuth } from "../auth/use-auth";
import { notifySavedDataReplaced } from "./demo-data-reset";
import { profileForAccount, profileStorageKey, readPatientProfile } from "./profile-storage";
import { notifyHealthInformationStorageChanged, subscribeToHealthInformationStorage } from "./use-health-information-storage";

/**
 * Makes sure the saved data on this browser is the signed-in account's (for example after an update, or when another
 * tab switched accounts), then fills My Profile with the account's name and birth date, and again after Clear Saved Data.
 */
export function ProfileFromAccount() {
  const auth = useAuth();
  const account = auth.status === "signed-in" ? auth.account : undefined;

  useEffect(() => {
    if (!account) return;
    try {
      if (switchDataTo(window.localStorage, account.id)) notifySavedDataReplaced();
    } catch {
      // Storage is unavailable; there is nothing to switch.
    }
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
