const storagePrefix = "renew360:";
const resetMarker = `${storagePrefix}demo-reset-version`;
let localResetCount = 0;

export const healthInformationChanged = "renew360:health-information-changed";

export function notifyHealthInformationStorageChanged() {
  window.dispatchEvent(new Event(healthInformationChanged));
}

export function readDemoResetVersion() {
  try {
    return `${localResetCount}:${window.localStorage.getItem(resetMarker) ?? ""}`;
  } catch {
    return `${localResetCount}:`;
  }
}

export function requestDemoDataReset() {
  if (!window.confirm("Clear saved RENEW Health information and reset open documents and analysis results in this browser? The built-in fictional demo will still be available. Clearing data cannot revoke information already sent to an external service.")) {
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
