import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { requestBrowserLocation, validateZipCode } from "./browser-location.ts";

const component = new URL("./healthcare-location.tsx", import.meta.url);
const provider = new URL("./resource-location.tsx", import.meta.url);
const hook = registerHooks({
  load(url, context, nextLoad) {
    if (url !== component.href && url !== provider.href) return nextLoad(url, context);
    const { outputText: source } = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
    });
    return { format: "module", shortCircuit: true, source };
  },
});
const { HealthcareLocation } = await import(component.href);
hook.deregister();

const coordinates = { latitude: 12.345678, longitude: -23.456789 };

test("initial rendering offers both controls without accessing geolocation", (t) => {
  const getCurrentPosition = t.mock.fn();
  const navigatorAccess = t.mock.getter(globalThis, "navigator", () => ({ geolocation: { getCurrentPosition } }));
  const html = renderToStaticMarkup(createElement(HealthcareLocation));
  assert.match(html, /Choose a location/);
  assert.match(html, /Sharing your location is optional/);
  assert.match(html, /Use My Location/);
  assert.match(html, /Clear Location/);
  assert.match(html, /Or enter your ZIP code/);
  assert.match(html, /autocomplete="off"/i);
  assert.match(html, /<input[^>]*inputMode="numeric"/);
  assert.doesNotMatch(html, /Location obtained successfully|ZIP code format accepted/);
  assert.equal(getCurrentPosition.mock.callCount(), 0);
  assert.equal(navigatorAccess.mock.callCount(), 0);
});

test("a requested browser location returns only coordinates and does not persist or transmit them", (t) => {
  const unexpected = () => { throw new Error("Unexpected write or network call"); };
  const network = t.mock.method(globalThis, "fetch", unexpected);
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const write = t.mock.fn(unexpected);
  const windowStub = {
    localStorage: { setItem: write },
    sessionStorage: { setItem: write },
    document: { set cookie(value) { write(value); } },
  };
  Object.defineProperty(globalThis, "window", { value: windowStub, configurable: true });
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  });
  const getCurrentPosition = t.mock.fn((success) => success({ coords: { ...coordinates, accuracy: 100 }, timestamp: 1 }));
  const receive = t.mock.fn();
  requestBrowserLocation({ getCurrentPosition }, new AbortController().signal, receive);
  assert.equal(getCurrentPosition.mock.callCount(), 1);
  assert.deepEqual(getCurrentPosition.mock.calls[0].arguments[2], { enableHighAccuracy: false, maximumAge: 0, timeout: 10000 });
  assert.deepEqual(receive.mock.calls[0].arguments, [{ status: "located", coordinates }]);
  assert.equal(validateZipCode("02108"), "02108");
  assert.equal(write.mock.callCount(), 0);
  assert.equal(network.mock.callCount(), 0);
});

test("handles permission denial, unavailable position, timeout, and an unsupported browser", () => {
  const signal = new AbortController().signal;
  const results = [];
  const receive = (result) => results.push(result);
  requestBrowserLocation(undefined, signal, receive);
  for (const code of [1, 2, 3]) {
    const error = { code, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 };
    requestBrowserLocation({ getCurrentPosition: (_success, failure) => failure(error) }, signal, receive);
  }
  requestBrowserLocation({ getCurrentPosition: () => { throw new Error("Provider unavailable"); } }, signal, receive);
  assert.deepEqual(results.map(({ status }) => status), ["unsupported", "denied", "unavailable", "timed-out", "unavailable"]);
});

test("clearing or replacing a pending location request ignores its late callbacks", () => {
  const pending = new AbortController();
  const results = [];
  let publish;
  let fail;
  requestBrowserLocation({
    getCurrentPosition(success, failure) {
      publish = success;
      fail = failure;
    },
  }, pending.signal, (result) => results.push(result));
  pending.abort();
  publish({ coords: coordinates });
  fail({ code: 1, PERMISSION_DENIED: 1 });
  requestBrowserLocation(undefined, pending.signal, (result) => results.push(result));
  assert.deepEqual(results, []);
});

test("ZIP validation preserves leading zeros and accepts only five ASCII digits", () => {
  for (const [text, zip] of [["02108", "02108"], [" 90210 ", "90210"]]) assert.equal(validateZipCode(text), zip);
  for (const value of ["", "1234", "123456", "02108-1234", "0210x", "01 234", "１２３４５"]) {
    assert.equal(validateZipCode(value), undefined);
  }
});
