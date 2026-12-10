import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/** Today's date (YYYY-MM-DD) in the browser; empty while prerendering, so the page never shows a build-time date. */
export function useToday() {
  return useSyncExternalStore(noSubscription, () => new Date().toISOString().slice(0, 10), () => "");
}
