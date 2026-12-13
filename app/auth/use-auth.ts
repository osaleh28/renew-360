import { useMemo, useSyncExternalStore } from "react";
import {
  accountsStorageKey, authChangedEvent, readAccounts, readSession, sessionStorageKey, type Account,
} from "./accounts.ts";
import { packAwayData, switchDataTo } from "./account-data.ts";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(authChangedEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(authChangedEvent, onChange);
  };
}

function read(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** "unknown" while prerendering, so pages never decide sign-in state on the server. */
export function useAuth() {
  const accountsRaw = useSyncExternalStore(subscribe, () => read(accountsStorageKey), () => "unknown");
  const sessionRaw = useSyncExternalStore(subscribe, () => read(sessionStorageKey), () => "unknown");
  return useMemo(() => {
    if (accountsRaw === "unknown" || sessionRaw === "unknown") return { status: "unknown" as const, accounts: [] as Account[] };
    const accounts = readAccounts(accountsRaw);
    const signedIn = readSession(sessionRaw, accounts);
    return signedIn
      ? { status: "signed-in" as const, accounts, account: signedIn.account }
      : { status: "signed-out" as const, accounts };
  }, [accountsRaw, sessionRaw]);
}

export function saveAccounts(accounts: readonly Account[]) {
  window.localStorage.setItem(accountsStorageKey, JSON.stringify(accounts));
  window.dispatchEvent(new Event(authChangedEvent));
}

export function startSession(account: Account) {
  // Show only this account's saved records and health information, and none of an earlier visitor's chat.
  try {
    switchDataTo(window.localStorage, account.id);
    window.sessionStorage.removeItem("renew-stethy");
  } catch {
    // Storage is unavailable; the pages will have nothing saved to show.
  }
  window.localStorage.setItem(sessionStorageKey, JSON.stringify({ accountId: account.id, signedInAt: Date.now() }));
  window.dispatchEvent(new Event(authChangedEvent));
}

export function endSession() {
  try {
    window.localStorage.removeItem(sessionStorageKey);
    packAwayData(window.localStorage);
    window.sessionStorage.removeItem("renew-stethy");
  } catch {
    // Nothing to remove.
  }
  window.dispatchEvent(new Event(authChangedEvent));
}
