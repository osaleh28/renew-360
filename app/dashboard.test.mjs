import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const root = new URL("../", import.meta.url);
const app = new URL("./", import.meta.url);
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(root.href) && !context.parentURL.includes("/node_modules/")) {
      if (specifier === "server-only") return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
      if (specifier === "next/link") return nextResolve("next/link.js", context);
      if (specifier === "next/image") return nextResolve("next/image.js", context);
      const relative = specifier.startsWith("./") || specifier.startsWith("../");
      const alias = specifier.startsWith("@/");
      if (relative || alias) {
        const target = alias ? new URL(specifier.slice(2), root) : new URL(specifier, context.parentURL);
        const source = [target.href, target.href + ".ts", target.href + ".tsx"]
          .find((href) => /\.tsx?$/.test(href) && existsSync(fileURLToPath(href)));
        if (source) return nextResolve(source, context);
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.startsWith(app.href) || !url.endsWith(".tsx")) return nextLoad(url, context);
    const { outputText: source } = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: "module", shortCircuit: true, source };
  },
});
const { default: Home } = await import("./page.tsx");
const { DashboardShell } = await import("./components/dashboard-shell.tsx");
const { default: LoginPage } = await import("./login/page.tsx");
hook.deregister();

function hrefs(markup) {
  return [...markup.matchAll(/href="([^"]+)"/g)].map(([, href]) => href);
}

test("CareRoute and its nearby-search API are gone", () => {
  for (const path of ["careroute", "navigator", "nearby-healthcare-privacy", "api/nearby-healthcare"]) {
    assert.equal(existsSync(new URL(path, app)), false, path);
  }
});

test("Home leads with the RENEW Health identity, an empty-records start, and quick actions", () => {
  const page = renderToStaticMarkup(createElement(Home));
  const main = page.match(/<main\b[\s\S]*?<\/main>/)?.[0];
  assert.ok(main);
  assert.match(main, /<h1[^>]*>RENEW Health<\/h1>/);
  assert.match(main, /Reclaim your health\. Rebuild your future\./);
  assert.match(main, /My records at a glance[\s\S]*href="\/handoff-intelligence"[^>]*>Upload documents[\s\S]*Load sample records/);
  const actions = main.match(/id="home-actions"[\s\S]*?<\/ul>/)?.[0];
  assert.ok(actions);
  assert.deepEqual(hrefs(actions), ["/handoff-intelligence", "/discrepancies", "/visit-prep", "/medbridge", "/ask"]);
  assert.ok(main.indexOf("home-actions") < main.indexOf('id="health-information-heading"'));
  assert.doesNotMatch(main, /incarcerat/i);
});

test("both navigation layouts group every page under the same destinations", () => {
  const groups = ["/", "/handoff-intelligence", "/discrepancies", "/my-health", "/journey", "/visit-prep", "/medbridge",
    "/reentry-plan", "/whats-missing", "/ask"];
  const views = ["dashboard", "handoff-intelligence", "medbridge", "discrepancies", "ask", "medsafe", "patient-profile"];
  for (const view of views) {
    const page = renderToStaticMarkup(createElement(DashboardShell, { view }));
    const primaryNavs = [...page.matchAll(/<nav aria-label="Main navigation"[\s\S]*?<\/nav>/g)];
    assert.equal(primaryNavs.length, 2);
    assert.doesNotMatch(page, /href="\/(medsafe|navigator|careroute)"/);
    assert.match(page, /Demonstration, not clinically validated|demonstration, not a clinically validated/);
    for (const [nav] of primaryNavs) {
      assert.deepEqual(hrefs(nav), groups, view);
      assert.match(nav, /Home<\/a>[\s\S]*My Records[\s\S]*My Documents<\/a>[\s\S]*Prepare[\s\S]*Health Passport<\/a>[\s\S]*My Plan[\s\S]*Ask RENEW<\/a>/);
      const primaryView = !["medsafe", "patient-profile"].includes(view);
      assert.equal([...nav.matchAll(/aria-current="page"/g)].length, primaryView ? 1 : 0, view);
    }
  }
});

test("Home keeps all patient editors and reset without standalone or planned module cards", () => {
  const page = renderToStaticMarkup(createElement(Home));
  assert.doesNotMatch(page, /Additional Tools|Planned features|Patients directory|Reports|href="\/(medsafe|navigator|careroute)"/);
  assert.match(page, /id="health-information-heading"[^>]*>Manage My Information/);
  assert.match(page, /<a[^>]*href="\/login"[^>]*>Patient Login<\/a>/);
  assert.match(page, /My profile[\s\S]*Add your name/);
  assert.doesNotMatch(page, /Marcus|Robinson|DEMO-001/);
  assert.doesNotMatch(page, /healthcare-barriers|Healthcare Barriers|Add Barrier/);
  for (const label of ["Add Condition", "Add Medication", "Add Allergy", "Clear Saved Data"]) {
    assert.ok(page.includes(label), label);
  }
  assert.doesNotMatch(page, /synthetic|Not for Clinical Use/i);
  assert.match(page, /fictional sample records/);
});

test("Patient Login renders RENEW branding, the demo-only notice, and responsive layout", () => {
  const page = renderToStaticMarkup(createElement(LoginPage));
  assert.match(page, /<main[^>]*min-h-dvh/);
  assert.match(page, /md:grid-cols-/);
  assert.match(page, /class="brand-mark" aria-hidden="true"/);
  assert.match(page, /RENEW Health[\s\S]*Reclaim your health\. Rebuild your future\./);
  assert.match(page, /<h1[^>]*>Welcome back<\/h1>/);
  assert.match(page, /This is a demo environment\. Do not enter or upload real patient information\./);
});

test("Patient Login disables credential entry and has no credential submission mechanism", () => {
  const page = renderToStaticMarkup(createElement(LoginPage));
  assert.match(page, /<label for="login-email"[^>]*>Email address<\/label>/);
  assert.match(page, /<input id="login-email" type="email" disabled=""[^>]*>/);
  assert.match(page, /<label for="login-password"[^>]*>Password<\/label>/);
  assert.match(page, /<input id="login-password" type="password" disabled=""[^>]*>/);
  assert.match(page, /<button type="button" disabled="" aria-describedby="sign-in-status"[^>]*>Sign In \(unavailable\)<\/button>/);
  assert.match(page, /id="sign-in-status"[^>]*>Patient accounts are not available yet\./);
  assert.doesNotMatch(page, /<form\b|\s(?:name|action|method|value)="/i);
});

test("Patient Login links to the coming soon notice and Dashboard in keyboard order", () => {
  const page = renderToStaticMarkup(createElement(LoginPage));
  assert.deepEqual(hrefs(page), ["#account-availability", "/"]);
  assert.match(page, /href="#account-availability" aria-describedby="account-availability"[^>]*>Create Account<\/a>/);
  assert.match(page, /id="account-availability" tabindex="-1"[^>]*>Coming soon\.<\/span>/);
  assert.match(page, /<a[^>]*href="\/"[^>]*>Explore Demo /);
  assert.doesNotMatch(page, /tabindex="[0-9]+"/i);
});
