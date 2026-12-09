import { useSyncExternalStore } from "react";

const healthInformationChanged = "renew360:health-information-changed";

export function subscribeToHealthInformationStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(healthInformationChanged, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(healthInformationChanged, onChange);
  };
}

export function readHealthInformationSnapshot(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function notifyHealthInformationStorageChanged() {
  window.dispatchEvent(new Event(healthInformationChanged));
}

export function useHealthInformationStorage(key: string) {
  const snapshot = useSyncExternalStore(subscribeToHealthInformationStorage, () => readHealthInformationSnapshot(key), () => null);

  function save(data: object, expectedSnapshot: string | null) {
    try {
      if (window.localStorage.getItem(key) !== expectedSnapshot) return "changed";
      window.localStorage.setItem(key, JSON.stringify(data));
    } catch {
      return "unavailable";
    }

    notifyHealthInformationStorageChanged();
    return "saved";
  }

  return { snapshot, save };
}
