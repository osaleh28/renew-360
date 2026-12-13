import assert from "node:assert/strict";
import test from "node:test";
import { checkAiRequest, isSameSiteRequest, resetAiRequestLimits, takeAiRequestSlot } from "./ai-request-guard.ts";

const request = (headers: Record<string, string>) => new Request("https://renew-360.vercel.app/api/openai/extract", { method: "POST", headers });
const fromSite = (ip = "203.0.113.5") => request({ host: "renew-360.vercel.app", origin: "https://renew-360.vercel.app", "sec-fetch-site": "same-origin", "x-real-ip": ip });

test("AI requests are accepted only from RENEW's own pages", () => {
  assert.equal(isSameSiteRequest(fromSite()), true);
  assert.equal(isSameSiteRequest(request({ host: "renew-360.vercel.app" })), false, "no origin, e.g. a script");
  assert.equal(isSameSiteRequest(request({ host: "renew-360.vercel.app", origin: "https://evil.example" })), false);
  assert.equal(isSameSiteRequest(request({ host: "renew-360.vercel.app", origin: "https://renew-360.vercel.app", "sec-fetch-site": "cross-site" })), false);
  resetAiRequestLimits();
  assert.equal(checkAiRequest(request({ host: "renew-360.vercel.app", origin: "https://evil.example" })), "forbidden");
  assert.equal(checkAiRequest(fromSite()), "allowed");
});

test("each visitor gets 15 AI requests per 10 minutes", () => {
  resetAiRequestLimits();
  const now = 1_000_000;
  for (let i = 0; i < 15; i += 1) assert.equal(takeAiRequestSlot(fromSite("198.51.100.1"), now), true);
  assert.equal(takeAiRequestSlot(fromSite("198.51.100.1"), now), false);
  assert.equal(takeAiRequestSlot(fromSite("198.51.100.2"), now), true, "other visitors are not affected");
  assert.equal(takeAiRequestSlot(fromSite("198.51.100.1"), now + 10 * 60 * 1000), true, "the limit resets");
});

test("the whole site is capped at 150 AI requests an hour", () => {
  resetAiRequestLimits();
  const now = 5_000_000;
  for (let i = 0; i < 150; i += 1) assert.equal(takeAiRequestSlot(fromSite(`192.0.2.${i % 200}-${i}`), now), true);
  assert.equal(takeAiRequestSlot(fromSite("192.0.2.250"), now), false);
  assert.equal(takeAiRequestSlot(fromSite("192.0.2.250"), now + 60 * 60 * 1000), true);
});
