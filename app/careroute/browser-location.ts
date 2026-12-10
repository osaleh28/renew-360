export type BrowserLocationResult =
  | { status: "located"; coordinates: { latitude: number; longitude: number } }
  | { status: "denied" | "unavailable" | "timed-out" | "unsupported" };

export function requestBrowserLocation(
  geolocation: Pick<Geolocation, "getCurrentPosition"> | undefined,
  signal: AbortSignal,
  onResult: (result: BrowserLocationResult) => void,
) {
  if (signal.aborted) return;
  if (!geolocation) {
    onResult({ status: "unsupported" });
    return;
  }

  function report(result: BrowserLocationResult) {
    if (!signal.aborted) onResult(result);
  }

  try {
    geolocation.getCurrentPosition(
      ({ coords: { latitude, longitude } }) => report({ status: "located", coordinates: { latitude, longitude } }),
      (error) => {
        if (error.code === error.PERMISSION_DENIED) report({ status: "denied" });
        else if (error.code === error.TIMEOUT) report({ status: "timed-out" });
        else report({ status: "unavailable" });
      },
      { enableHighAccuracy: false, maximumAge: 0, timeout: 10_000 },
    );
  } catch {
    report({ status: "unavailable" });
  }
}

export function validateZipCode(value: string): string | undefined {
  const zip = value.trim();
  return /^[0-9]{5}$/.test(zip) ? zip : undefined;
}
