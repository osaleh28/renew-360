import { useSyncExternalStore } from "react";
import { healthInformationChanged, notifyHealthInformationStorageChanged, readDemoResetVersion } from "./demo-data-reset.ts";

export { notifyHealthInformationStorageChanged } from "./demo-data-reset.ts";

export function subscribeToHealthInformationStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("pageshow", onChange);
  window.addEventListener(healthInformationChanged, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("pageshow", onChange);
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

export function useDemoResetVersion() {
  return useSyncExternalStore(subscribeToHealthInformationStorage, readDemoResetVersion, () => "0:");
}

export function saveHealthInformationSnapshot(key: string, data: object, expectedSnapshot: string | null, resetVersion: string) {
  try {
    if (readDemoResetVersion() !== resetVersion || window.localStorage.getItem(key) !== expectedSnapshot) return "changed";
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    return "unavailable";
  }
  notifyHealthInformationStorageChanged();
  return "saved";
}

export function useHealthInformationStorage(key: string) {
  const snapshot = useSyncExternalStore(subscribeToHealthInformationStorage, () => readHealthInformationSnapshot(key), () => null);
  const resetVersion = useDemoResetVersion();
  return {
    snapshot,
    save: (data: object, expectedSnapshot: string | null) => saveHealthInformationSnapshot(key, data, expectedSnapshot, resetVersion),
  };
}
