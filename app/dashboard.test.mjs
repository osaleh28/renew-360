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
      if (specifier === "next/link") return nextResolve("next/link.js", context);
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

const primaryRoutes = ["/", "/handoff-intelligence", "/careroute", "/medbridge"];

function hrefs(markup) {
  return [...markup.matchAll(/href="([^"]+)"/g)].map(([, href]) => href);
}

test("Dashboard leads with the RENEW Health identity, workflow, and Compare Medical Records action", () => {
  const page = renderToStaticMarkup(createElement(Home));
  const main = page.match(/<main\b[\s\S]*?<\/main>/)?.[0];
  assert.ok(main);
  const journey = main.match(/<ul aria-label="Dashboard actions"[\s\S]*?<\/ul>/)?.[0];
  assert.ok(journey);
  assert.deepEqual(hrefs(journey), primaryRoutes.slice(1));
  assert.match(journey, /Compare Medical Records[\s\S]*CareRoute[\s\S]*Health Passport/);
  assert.match(journey, /Review possible differences and find healthcare resources\./);
  assert.match(journey, /Prepare for an appointment and print your health information\./);
  assert.match(main, /<h1[^>]*>RENEW Health<\/h1>/);
  assert.match(main, /Bridging the gaps between medical records\./);
  assert.match(main, /Compare\. Verify\. Resolve\./);
  assert.match(main, /Compare → Verify → Resolve/);
  assert.ok(main.indexOf(journey) < main.indexOf('id="health-information-heading"'));
  assert.match(journey, /aria-labelledby="start-comparing"/);
});

test("both navigation layouts show only the four main destinations", () => {
  const views = ["dashboard", "handoff-intelligence", "careroute", "medbridge", "medsafe", "navigator", "patient-profile"];
  for (const view of views) {
    const page = renderToStaticMarkup(createElement(DashboardShell, { view }));
    const primaryNavs = [...page.matchAll(/<nav aria-label="Main navigation"[\s\S]*?<\/nav>/g)];
    assert.equal(primaryNavs.length, 2);
    assert.doesNotMatch(page, /aria-label="Additional tools"|href="\/(medsafe|navigator)"/);
    for (const [nav] of primaryNavs) {
      assert.deepEqual(hrefs(nav), primaryRoutes, view);
      assert.match(nav, /Dashboard<\/a>[\s\S]*Compare<\/a>[\s\S]*CareRoute<\/a>[\s\S]*Health Passport<\/a>/);
      const primaryView = ["dashboard", "handoff-intelligence", "careroute", "medbridge"].includes(view);
      assert.equal([...nav.matchAll(/aria-current="page"/g)].length, primaryView ? 1 : 0, view);
    }
  }
});

test("the Dashboard uses neutral placeholders for unavailable comparison status and history", () => {
  const page = renderToStaticMarkup(createElement(Home));
  assert.match(page, /Latest Saved Comparison[\s\S]*Compare two fictional records to see saved results here\./);
  assert.match(page, /Verification<\/dt><dd>Not tracked yet/);
  assert.match(page, /Resolution<\/dt><dd>Not tracked yet/);
  assert.match(page, /Comparison history<\/dt><dd>Latest saved comparison only/);
  assert.doesNotMatch(page, /\d+ (?:verified|resolved|comparisons)\b/i);
});

test("Dashboard keeps all patient editors and reset without standalone or planned module cards", () => {
  const page = renderToStaticMarkup(createElement(Home));
  assert.doesNotMatch(page, /Additional Tools|Planned features|Patients directory|Reports|href="\/(medsafe|navigator)"/);
  assert.match(page, /id="health-information-heading"[^>]*>Manage My Information/);
  assert.match(page, /<a[^>]*href="\/login"[^>]*>Patient Login<\/a>/);
  assert.match(page, /href="\/patients\/DEMO-001"[^>]*>View Patient Profile/);
  assert.match(page, /id="healthcare-barriers"/);
  for (const label of ["Add Condition", "Add Medication", "Add Allergy", "Add Barrier", "Clear Demo Data"]) {
    assert.ok(page.includes(label), label);
  }
  assert.match(page, /Synthetic Demo — Not for Clinical Use\./);
});

test("Patient Login renders RENEW branding, the demo-only notice, and responsive layout", () => {
  const page = renderToStaticMarkup(createElement(LoginPage));
  assert.match(page, /<main[^>]*min-h-dvh/);
  assert.match(page, /md:grid-cols-/);
  assert.match(page, /class="brand-mark" aria-hidden="true"/);
  assert.match(page, /RENEW Health[\s\S]*Bridging the gaps between medical records\./);
  assert.match(page, /<h1[^>]*>Welcome back<\/h1>/);
  assert.match(page, /Use fictional data only\. Do not enter or upload real patient information\./);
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
