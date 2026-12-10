// Accepts a request only when the browser's Origin matches the host it actually connected to.
// Next.js may report request.url as "localhost" while the browser uses "127.0.0.1", so the
// Host header (falling back to the request URL) is the reliable comparison.
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  return origin === `${url.protocol}//${host}`;
}
