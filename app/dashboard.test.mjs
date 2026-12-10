import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { getResourceFinderLinks } from "./careroute/healthcare-resources.ts";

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
const { default: CareRoutePage } = await import("./careroute/page.tsx");
const { getNearbySearchMessage, moveResourceOption } = await import("./careroute/nearby-healthcare-search.tsx");
hook.deregister();

const primaryRoutes = ["/", "/handoff-intelligence", "/careroute", "/medbridge"];

function hrefs(markup) {
  return [...markup.matchAll(/href="([^"]+)"/g)].map(([, href]) => href);
}

test("CareRoute keeps comparison follow-up above the resource finder and leaves legacy barrier questionnaires off the page", (t) => {
  const previous = process.env.GOOGLE_PLACES_LIVE_SEARCH;
  process.env.GOOGLE_PLACES_LIVE_SEARCH = "false";
  t.after(() => {
    if (previous === undefined) delete process.env.GOOGLE_PLACES_LIVE_SEARCH;
    else process.env.GOOGLE_PLACES_LIVE_SEARCH = previous;
  });
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("opening CareRoute should not request a provider"));
  const page = renderToStaticMarkup(createElement(CareRoutePage));
  const main = page.match(/<main\b[\s\S]*?<\/main>/)?.[0];
  assert.ok(main);
  assert.match(main, /<h1[^>]*>CareRoute — My Next Steps<\/h1>/);
  assert.match(main, /id="my-next-steps"[^>]*>[\s\S]*No follow-up items yet\. Compare two medical records to get started\./);
  assert.match(main, /href="\/handoff-intelligence#document-comparison"[^>]*>Compare My Records<\/a>/);
  assert.match(main, /id="my-next-steps"[\s\S]*id="find-resources"/);
  assert.match(main, /id="careroute-plan-heading"[^>]*>Find Resources/);
  assert.match(main, /Free or low-cost clinics[\s\S]*Clinics that may accept Medicaid[\s\S]*Pharmacy assistance[\s\S]*Transportation assistance/);
  assert.match(main, /Live resource search is unavailable[\s\S]*disabled=""[^>]*>Use My Location/);
  assert.match(main, /Or enter your ZIP code[\s\S]*HRSA Find a Health Center/);
  assert.match(main, /This option didn&#x27;t work — show another/);
  assert.match(page, /Clear Saved Data/);
  assert.doesNotMatch(main, /<h[1-6][^>]*>(?:Your Healthcare Barriers|Your Healthcare Access Plan|Medication Access Support)<|Share location and search<\/button>/i);
  assert.equal(fetch.mock.callCount(), 0);
});

test("the resource finder advances to unviewed options and allows revisiting earlier results", () => {
  const first = { current: 0, furthest: 0 };
  const second = moveResourceOption(first, "another", 3);
  assert.deepEqual(second, { current: 1, furthest: 1 });
  const revisit = moveResourceOption(second, "earlier", 3);
  assert.deepEqual(revisit, { current: 0, furthest: 1 });
  assert.deepEqual(moveResourceOption(revisit, "later", 3), second);
  const third = moveResourceOption(revisit, "another", 3);
  assert.deepEqual(third, { current: 2, furthest: 2 });
  assert.deepEqual(moveResourceOption(moveResourceOption(third, "earlier", 3), "another", 3), { current: 1, furthest: 2 });
  assert.equal(moveResourceOption(first, "another", 0), first);
  assert.equal(moveResourceOption(first, "another", 1), first);
});

test("ZIP fallback stays within official category links and empty live results point to them", () => {
  for (const category of ["low-cost", "medicaid", "pharmacy"]) {
    const [hrsa] = getResourceFinderLinks(category, "02108");
    assert.equal(hrsa.href, "https://findahealthcenter.hrsa.gov/");
    assert.equal(hrsa.zipHref, "https://findahealthcenter.hrsa.gov/?zip=02108");
    assert.ok(getResourceFinderLinks(category, "patient details").every(({ zipHref }) => !zipHref));
  }
  assert.ok(getResourceFinderLinks("medicaid").some(({ name }) => name === "Medicaid and CHIP Coverage"));
  assert.deepEqual(getResourceFinderLinks("transportation", "02108").map(({ name, zipHref }) => [name, zipHref]),
    [["Medicaid Transportation Information", undefined], ["211 Local Assistance", undefined]]);
  assert.match(getNearbySearchMessage({ status: "results", places: [] }), /No nearby listings were returned.*official directory links/);
  assert.match(getNearbySearchMessage({ status: "unavailable" }), /unavailable.*official directory links/);
});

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
  assert.match(page, /Latest Saved Comparison[\s\S]*Compare two records to see saved results here\./);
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
  assert.doesNotMatch(page, /healthcare-barriers|Healthcare Barriers|Add Barrier/);
  for (const label of ["Add Condition", "Add Medication", "Add Allergy", "Clear Saved Data"]) {
    assert.ok(page.includes(label), label);
  }
  assert.doesNotMatch(page, /fictional|synthetic|demonstration|Not for Clinical Use/i);
});

test("Patient Login renders RENEW branding, the demo-only notice, and responsive layout", () => {
  const page = renderToStaticMarkup(createElement(LoginPage));
  assert.match(page, /<main[^>]*min-h-dvh/);
  assert.match(page, /md:grid-cols-/);
  assert.match(page, /class="brand-mark" aria-hidden="true"/);
  assert.match(page, /RENEW Health[\s\S]*Bridging the gaps between medical records\./);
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
