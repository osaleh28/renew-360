const storagePrefix = "renew360:";
const resetMarker = `${storagePrefix}demo-reset-version`;
let localResetCount = 0;

export const healthInformationChanged = "renew360:health-information-changed";

export function notifyHealthInformationStorageChanged() {
  window.dispatchEvent(new Event(healthInformationChanged));
}

/** Tells open pages that the saved data was swapped for another account's, so they start fresh. */
export function notifySavedDataReplaced() {
  localResetCount += 1;
  notifyHealthInformationStorageChanged();
}

export function readDemoResetVersion() {
  try {
    return `${localResetCount}:${window.localStorage.getItem(resetMarker) ?? ""}`;
  } catch {
    return `${localResetCount}:`;
  }
}

export function requestDemoDataReset() {
  if (!window.confirm("Clear everything RENEW 360 saved for your account in this browser? This removes your documents, discrepancy answers, visit questions, and the conditions, medications, and allergies you added. Your account stays. This cannot be undone, and it cannot revoke information already sent to an external service.")) {
    return "cancelled";
  }

  localResetCount += 1;
  try {
    const storage = window.localStorage;
    // Invalidate work in other tabs before removing its saved inputs and results.
    storage.setItem(resetMarker, crypto.randomUUID());
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
    for (const key of keys) {
      if (key?.startsWith(storagePrefix) && key !== resetMarker) storage.removeItem(key);
    }
    return "cleared";
  } catch {
    return "unavailable";
  } finally {
    notifyHealthInformationStorageChanged();
  }
}
