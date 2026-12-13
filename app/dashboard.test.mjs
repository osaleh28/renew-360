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
const { default: SignUpPage } = await import("./signup/page.tsx");
hook.deregister();

function hrefs(markup) {
  return [...markup.matchAll(/href="([^"]+)"/g)].map(([, href]) => href);
}

test("CareRoute and its nearby-search API are gone", () => {
  for (const path of ["careroute", "navigator", "nearby-healthcare-privacy", "api/nearby-healthcare"]) {
    assert.equal(existsSync(new URL(path, app)), false, path);
  }
});

test("Home leads with the RENEW 360 identity and quick actions; the records summary waits for records", () => {
  const page = renderToStaticMarkup(createElement(Home));
  const main = page.match(/<main\b[\s\S]*?<\/main>/)?.[0];
  assert.ok(main);
  assert.match(main, /<h1[^>]*>RENEW 360<\/h1>/);
  assert.match(main, /Reclaim Your Health\. Rebuild Your Future/);
  assert.doesNotMatch(main, /My records at a glance/, "no empty summary before any records");
  assert.ok(main.indexOf('id="dashboard-heading"') < main.indexOf('id="home-actions"'));
  assert.doesNotMatch(main, /sample records/i);
  const actions = main.match(/id="home-actions"[\s\S]*?<\/ul>/)?.[0];
  assert.ok(actions);
  assert.deepEqual(hrefs(actions), ["/handoff-intelligence", "/discrepancies", "/visit-prep", "/medbridge"]);
  assert.match(actions, /Ask Stethy/);
  assert.ok(main.indexOf("home-actions") < main.indexOf('id="health-information-heading"'));
  assert.doesNotMatch(main, /incarcerat/i);
});

test("both navigation layouts group every page under the same destinations", () => {
  const groups = ["/", "/handoff-intelligence", "/discrepancies", "/whats-missing", "/my-health", "/journey", "/visit-prep", "/medbridge"];
  const views = ["dashboard", "handoff-intelligence", "medbridge", "discrepancies", "medsafe", "patient-profile"];
  for (const view of views) {
    const page = renderToStaticMarkup(createElement(DashboardShell, { view }));
    const primaryNavs = [...page.matchAll(/<nav aria-label="Main navigation"[\s\S]*?<\/nav>/g)];
    assert.equal(primaryNavs.length, 2);
    assert.doesNotMatch(page, /href="\/(medsafe|navigator|careroute)"/);
    assert.match(page, /Demonstration, not clinically validated|demonstration, not a clinically validated/);
    for (const [nav] of primaryNavs) {
      assert.deepEqual(hrefs(nav), groups, view);
      assert.match(nav, /Home<\/a>[\s\S]*My Records[\s\S]*My Documents<\/a>[\s\S]*Prepare[\s\S]*Health Passport<\/a>/);
      const primaryView = !["medsafe", "patient-profile"].includes(view);
      assert.equal([...nav.matchAll(/aria-current="page"/g)].length, primaryView ? 1 : 0, view);
    }
  }
});

test("Home keeps all patient editors and reset without standalone or planned module cards", () => {
  const page = renderToStaticMarkup(createElement(Home));
  assert.doesNotMatch(page, /Additional Tools|Planned features|Patients directory|Reports|href="\/(medsafe|navigator|careroute)"/);
  assert.match(page, /id="health-information-heading"[^>]*>Manage My Information/);
  assert.match(page, /My profile[\s\S]*Add your name/);
  assert.doesNotMatch(page, /Marcus|Robinson|DEMO-001/);
  assert.doesNotMatch(page, /healthcare-barriers|Healthcare Barriers|Add Barrier/);
  for (const label of ["Add Condition", "Add Medication", "Add Allergy", "Clear Saved Data"]) {
    assert.ok(page.includes(label), label);
  }
  assert.doesNotMatch(page, /synthetic|Not for Clinical Use/i);
  assert.doesNotMatch(page, /Load sample|Use sample records/);
});

test("Log in centers the RENEW 360 logo above Google, email and password sign-in, and links to Sign up", () => {
  const page = renderToStaticMarkup(createElement(LoginPage));
  assert.match(page, /<main[^>]*min-h-dvh/);
  assert.match(page, /class="brand-mark" aria-hidden="true"[\s\S]*RENEW[\s\S]*Reclaim Your Health\. Rebuild Your Future/);
  assert.match(page, /<h1[^>]*>Log in<\/h1>/);
  assert.match(page, /Continue with Google/);
  assert.match(page, /<label for="login-email"[^>]*>Email address<\/label><input id="login-email" type="email" autocomplete="email"/i);
  assert.match(page, /<label for="login-password"[^>]*>Password<\/label><input id="login-password" type="password" autocomplete="current-password"/i);
  assert.match(page, /<button type="submit"[^>]*>Log in<\/button>/);
  assert.match(page, /href="\/signup"[^>]*>Sign up<\/a>/);
  assert.match(page, /not on a secure server/);
  assert.ok(page.indexOf("brand-mark") < page.indexOf("Continue with Google"));
  assert.ok(page.indexOf("Continue with Google") < page.indexOf("login-email"));
  assert.doesNotMatch(page, /\s(?:action|method)="/i);
});

test("Sign up asks for first and last name, email, password, and confirmation, in that order, and links back to Log in", () => {
  const page = renderToStaticMarkup(createElement(SignUpPage));
  assert.match(page, /<h1[^>]*>Create your account<\/h1>/);
  const fields = [["signup-firstName", "text", "First name"], ["signup-lastName", "text", "Last name"], ["signup-email", "email", "Email address"],
    ["signup-password", "password", "Password"], ["signup-confirmPassword", "password", "Confirm password"]];
  for (const [id, type, label] of fields) {
    assert.match(page, new RegExp(`<label for="${id}"[^>]*>${label}</label><input id="${id}" type="${type}"`), id);
  }
  const positions = fields.map(([id]) => page.indexOf(`id="${id}"`));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b), "fields appear in order");
  assert.doesNotMatch(page, /signup-username|signup-dateOfBirth|Date of birth/);
  assert.match(page, /<button type="submit"[^>]*>Sign up<\/button>/);
  assert.match(page, /href="\/login"[^>]*>Log in<\/a>/);
});

test("Clear Saved Data sits under Start over at the bottom of Home, not in the header or on other pages", () => {
  const home = renderToStaticMarkup(createElement(Home));
  const header = home.slice(0, home.indexOf('id="main-content"'));
  assert.doesNotMatch(header, /Clear Saved Data/);
  assert.match(home, /id="clear-saved-data-heading"[^>]*>Start over<\/h2>[\s\S]*Your account, name, and date of birth stay[\s\S]*>Clear Saved Data<\/button>/);
  assert.ok(home.indexOf("Start over") > home.indexOf("Manage My Information"), "after the Home content");
  const other = renderToStaticMarkup(createElement(DashboardShell, { view: "visit-prep" }, createElement("p", null, "page")));
  assert.doesNotMatch(other, /Clear Saved Data|Start over/);
});

test("My Documents offers no sample records shortcut", () => {
  const source = readFileSync(fileURLToPath(new URL("./records/record-library-panel.tsx", import.meta.url)), "utf8");
  assert.doesNotMatch(source, /sample records instead|UseSampleRecords/i);
});
