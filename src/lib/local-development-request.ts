const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

export function isLocalDevelopment(request: Request): boolean {
  if (process.env.NODE_ENV !== "development") return false;

  const host = request.headers.get("host");
  if (!host || !localHost.test(host)) return false;

  const origin = request.headers.get("origin");
  return origin === null || origin === `${new URL(request.url).protocol}//${host}`;
}
