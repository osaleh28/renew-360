import { useSyncExternalStore } from "react";

const healthInformationChanged = "renew360:health-information-changed";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(healthInformationChanged, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(healthInformationChanged, onChange);
  };
}

function readSnapshot(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function useHealthInformationStorage(key: string) {
  const snapshot = useSyncExternalStore(subscribe, () => readSnapshot(key), () => null);

  function save(data: object, expectedSnapshot: string | null) {
    try {
      if (window.localStorage.getItem(key) !== expectedSnapshot) return "changed";
      window.localStorage.setItem(key, JSON.stringify(data));
    } catch {
      return "unavailable";
    }

    window.dispatchEvent(new Event(healthInformationChanged));
    return "saved";
  }

  return { snapshot, save };
}
