import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { getHealthcareResourceLinks } from "../../careroute/healthcare-resources.ts";
import { submitNearbySearch } from "../../careroute/nearby-search-client.ts";

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
const { POST } = await import("./route.ts");
hook.deregister();

const endpoint = "https://renew.test/api/nearby-healthcare";
const limiter = "https://demo-redis.upstash.io/";
const google = "https://places.googleapis.com/v1/places:searchNearby";
const payload = { category: "clinics", latitude: 42.1234, longitude: -71.6789, consented: true };
const key = "test-key-not-a-credential";
const token = "test-limiter-token";

function configure(t, overrides = {}) {
  const environment = {
    GOOGLE_PLACES_LIVE_SEARCH: "true",
    GOOGLE_PLACES_API_KEY: key,
    UPSTASH_REDIS_REST_URL: limiter,
    UPSTASH_REDIS_REST_TOKEN: token,
    ...overrides,
  };
  const previous = Object.fromEntries(Object.keys(environment).map((name) => [name, process.env[name]]));
  for (const [name, value] of Object.entries(environment)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
}

function request(data = payload, origin = "https://renew.test") {
  return new Request(endpoint, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(data) });
}

function mockProviders(t, { quota = Response.json({ result: 1 }), places = Response.json({}) } = {}) {
  return t.mock.method(globalThis, "fetch", async (url) => {
    if (url === limiter) return quota.clone();
    if (url === google) return places.clone();
    throw new Error("Unexpected network destination");
  });
}

test("the route fails closed before outbound requests if disabled, unkeyed, or missing a valid shared limiter", async (t) => {
  const fetchMock = mockProviders(t);
  configure(t, { GOOGLE_PLACES_LIVE_SEARCH: undefined });
  assert.equal((await POST(request())).status, 404);
  process.env.GOOGLE_PLACES_LIVE_SEARCH = "true";
  delete process.env.GOOGLE_PLACES_API_KEY;
  assert.equal((await POST(request())).status, 404);
  process.env.GOOGLE_PLACES_API_KEY = key;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  assert.equal((await POST(request())).status, 404);
  process.env.UPSTASH_REDIS_REST_TOKEN = token;
  process.env.UPSTASH_REDIS_REST_URL = "https://demo-redis.upstash.io@unrelated.test/";
  assert.equal((await POST(request())).status, 404);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("rejects unconsented, non-healthcare, invalid, oversized, cross-origin, and patient-bearing requests before egress", async (t) => {
  configure(t);
  const fetchMock = mockProviders(t);
  for (const input of [
    { ...payload, consented: false }, { ...payload, category: "insurance" }, { ...payload, category: "__proto__" },
    { ...payload, latitude: 90.1 }, { ...payload, longitude: -181 }, { ...payload, latitude: "42" },
    { ...payload, patientId: "DEMO-001" }, { ...payload, ZIP: "02108" }, { ...payload, location: "x".repeat(600) },
  ]) assert.equal((await POST(request(input))).status, 400);
  assert.equal((await POST(request(payload, "https://unrelated.test"))).status, 403);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("uses the documented Google endpoint and allowlist, short timeout and bounded results without leaking credentials or patient information", async (t) => {
  configure(t);
  const timeout = t.mock.method(AbortSignal, "timeout", () => new AbortController().signal);
  const place = {
    displayName: { text: "Mock health center" }, formattedAddress: "Mock street",
    googleMapsUri: "https://maps.google.com/?cid=123",
    attributions: [{ provider: "Mock source", providerUri: "https://example.test/credits" }],
    rating: 4.5,
  };
  const fetchMock = mockProviders(t, { places: Response.json({ places: Array.from({ length: 6 }, () => place) }) });
  const result = await POST(request());
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("cache-control"), "no-store");
  const data = await result.json();
  assert.equal(data.places.length, 5);
  assert.deepEqual(data.places[0], {
    name: "Mock health center", address: "Mock street", mapsUrl: "https://maps.google.com/?cid=123",
    attributions: [{ provider: "Mock source", url: "https://example.test/credits" }],
  });
  const [[counterUrl, counter], [googleUrl, options]] = fetchMock.mock.calls.map(({ arguments: args }) => args);
  assert.equal(counterUrl, limiter);
  assert.equal(counter.headers.Authorization, "Bearer " + token);
  const redis = JSON.parse(counter.body);
  assert.equal(redis[0], "EVAL");
  assert.match(redis[1], /minute >= 5 or day >= 25/);
  assert.equal(redis[2], "2");
  assert.doesNotMatch(counter.body, /42\.1234|71\.6789|clinics|patient/i);
  assert.equal(googleUrl, google);
  assert.equal(options.headers["X-Goog-Api-Key"], key);
  assert.equal(options.headers["X-Goog-FieldMask"], "places.displayName,places.formattedAddress,places.googleMapsUri,places.attributions");
  assert.equal(options.redirect, "error");
  assert.equal(options.cache, "no-store");
  assert.ok(options.signal instanceof AbortSignal);
  assert.deepEqual(timeout.mock.calls.map(({ arguments: args }) => args[0]), [2500, 8000]);
  assert.deepEqual(JSON.parse(options.body), {
    includedTypes: ["medical_clinic", "medical_center"], maxResultCount: 5, rankPreference: "DISTANCE",
    locationRestriction: { circle: { center: { latitude: 42.1234, longitude: -71.6789 }, radius: 8000 } },
  });
  assert.doesNotMatch(JSON.stringify(data) + googleUrl + options.body, /test-key|test-limiter|consented|patient/i);
});

test("maps supported pharmacy and primary care categories and handles empty results", async (t) => {
  configure(t);
  const fetchMock = mockProviders(t);
  for (const [category, types] of [["pharmacies", ["pharmacy"]], ["primary-care", ["doctor", "medical_clinic"]]]) {
    const result = await POST(request({ ...payload, category, latitude: 90, longitude: -180 }));
    assert.deepEqual(await result.json(), { places: [] });
    assert.deepEqual(JSON.parse(fetchMock.mock.calls.at(-1).arguments[1].body).includedTypes, types);
  }
});

test("a denied or failed usage limit never calls Google", async (t) => {
  configure(t);
  const fetchMock = mockProviders(t, { quota: Response.json({ result: 0 }) });
  assert.equal((await POST(request())).status, 429);
  assert.equal(fetchMock.mock.callCount(), 1);
  fetchMock.mock.mockImplementation(async () => Response.json({ error: "upstream detail" }, { status: 503 }));
  assert.equal((await POST(request())).status, 503);
  fetchMock.mock.mockImplementation(async () => Response.json({ result: 1, error: "unexpected" }));
  assert.equal((await POST(request())).status, 503);
  assert.ok(fetchMock.mock.calls.every(({ arguments: args }) => args[0] === limiter));
});

test("provider errors and malformed payloads disclose no upstream detail, and unsafe returned links are removed", async (t) => {
  configure(t);
  const fetchMock = mockProviders(t, { places: Response.json({ detail: key }, { status: 401 }) });
  const failed = await POST(request());
  assert.equal(failed.status, 502);
  assert.deepEqual(await failed.json(), { error: "search_failed" });
  fetchMock.mock.mockImplementation(async (url) => url === limiter ? Response.json({ result: 1 }) : Response.json({ error: "bad" }));
  assert.equal((await POST(request())).status, 502);
  fetchMock.mock.mockImplementation(async (url) => url === limiter ? Response.json({ result: 1 })
    : Response.json({ places: [{ displayName: { text: "Mock place" }, googleMapsUri: "https://maps.google.com.unrelated.test/", attributions: [{ provider: "Mock source", providerUri: "javascript:alert(1)" }] }] }));
  assert.deepEqual(await (await POST(request())).json(), { places: [{ name: "Mock place", attributions: [{ provider: "Mock source" }] }] });
});

test("the browser sends nothing until consent, never uses ZIP as GPS, and posts only the selected category and coordinates", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({ places: [] }));
  const signal = new AbortController().signal;
  const location = { latitude: payload.latitude, longitude: payload.longitude, patientId: "DEMO-001" };
  assert.equal((await submitNearbySearch("clinics", location, false, signal)).status, "unavailable");
  assert.equal((await submitNearbySearch("clinics", { zip: "02108" }, true, signal)).status, "unavailable");
  const [fallback] = getHealthcareResourceLinks({ id: "barrier", type: "Primary care access", situation: "no-primary-care-provider" }, "02108");
  assert.match(fallback.zipHref, /zip=02108$/);
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.deepEqual(await submitNearbySearch("clinics", location, true, signal), { status: "results", places: [] });
  const [url, options] = fetchMock.mock.calls[0].arguments;
  assert.equal(url, "/api/nearby-healthcare");
  assert.deepEqual(JSON.parse(options.body), payload);
  assert.doesNotMatch(options.body + JSON.stringify(options.headers), /test-key|DEMO-001|diagnosis|medication/i);
  const source = readFileSync(new URL("../../../src/lib/google-places.ts", import.meta.url), "utf8");
  assert.match(source, /^import "server-only"/);
});
