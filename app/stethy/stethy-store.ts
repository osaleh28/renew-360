// Stethy's chat state lives in sessionStorage, so the conversation follows the person from page to page
// and is gone when the tab closes. It is cleared on log out and when saved data is cleared.

import type { StethyAnswer } from "@/src/lib/stethy-guide";

export type StethyMessage =
  | { id: number; from: "you"; text: string }
  | { id: number; from: "stethy"; answer: StethyAnswer };

export type StethyState = {
  open: boolean;
  messages: StethyMessage[];
  /** The page Stethy last greeted, so moving to a new page with the chat open gets a tip for that page. */
  greetedView?: string;
  /** Dismissed the "Need a hand?" bubble for this session. */
  teaserDismissed: boolean;
  /** The saved-data version the messages belong to; answers about old records are dropped after Clear Saved Data. */
  resetVersion?: string;
};

export const stethyStorageKey = "renew-stethy";
const changedEvent = "renew-stethy-changed";
const emptyState: StethyState = { open: false, messages: [], teaserDismissed: false };
const maxMessages = 60;

let cachedRaw: string | null | undefined;
let cachedState: StethyState = emptyState;

export function readStethyState(): StethyState {
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(stethyStorageKey);
  } catch {
    return emptyState;
  }
  if (raw === cachedRaw) return cachedState;
  cachedRaw = raw;
  try {
    const parsed = raw ? JSON.parse(raw) as Partial<StethyState> : {};
    cachedState = {
      open: parsed.open === true,
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      greetedView: typeof parsed.greetedView === "string" ? parsed.greetedView : undefined,
      teaserDismissed: parsed.teaserDismissed === true,
      resetVersion: typeof parsed.resetVersion === "string" ? parsed.resetVersion : undefined,
    };
  } catch {
    cachedState = emptyState;
  }
  return cachedState;
}

export function serverStethyState() {
  return emptyState;
}

export function updateStethyState(change: (state: StethyState) => StethyState) {
  const current = readStethyState();
  const next = change(current);
  if (next === current) return;
  try {
    window.sessionStorage.setItem(stethyStorageKey, JSON.stringify({ ...next, messages: next.messages.slice(-maxMessages) }));
  } catch {
    // Storage is full or blocked; the chat still works for this page.
  }
  window.dispatchEvent(new Event(changedEvent));
}

export function clearStethyState() {
  try {
    window.sessionStorage.removeItem(stethyStorageKey);
  } catch {
    // Nothing to remove.
  }
  window.dispatchEvent(new Event(changedEvent));
}

export function subscribeToStethy(onChange: () => void) {
  window.addEventListener(changedEvent, onChange);
  return () => window.removeEventListener(changedEvent, onChange);
}

/** Opens Stethy from anywhere in the app, for example a "Ask Stethy" button on Home. */
export const openStethyEvent = "renew-stethy-open";
export function openStethy() {
  window.dispatchEvent(new Event(openStethyEvent));
}
