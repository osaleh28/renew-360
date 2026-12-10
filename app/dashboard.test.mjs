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
hook.deregister();

const primaryRoutes = ["/handoff-intelligence", "/careroute", "/medbridge"];

function hrefs(markup) {
  return [...markup.matchAll(/href="([^"]+)"/g)].map(([, href]) => href);
}

test("Dashboard leads with the ordered journey and one Start Comparing action", () => {
  const page = renderToStaticMarkup(createElement(Home));
  const main = page.match(/<main\b[\s\S]*?<\/main>/)?.[0];
  assert.ok(main);
  const journey = main.match(/<ol aria-label="Your healthcare steps"[\s\S]*?<\/ol>/)?.[0];
  assert.ok(journey);
  assert.deepEqual(hrefs(journey), primaryRoutes);
  assert.match(journey, /Compare My Records[\s\S]*Start Comparing[\s\S]*My Next Steps[\s\S]*My Health Summary/);
  assert.match(journey, /Review possible differences and find healthcare resources\./);
  assert.match(journey, /Prepare for an appointment and print your health information\./);
  assert.match(main, /Bridging the gaps in healthcare transitions\./);
  assert.match(page, /RENEW Health Dashboard/);
  assert.ok(main.indexOf(journey) < main.indexOf('id="additional-tools"'));
  assert.ok(main.indexOf('id="additional-tools"') < main.indexOf('id="health-information-heading"'));
  assert.match(journey, /aria-labelledby="start-comparing"/);
});

test("both navigation layouts prioritize the journey and keep supporting routes accessible", () => {
  const views = ["dashboard", "handoff-intelligence", "careroute", "medbridge", "medsafe", "navigator", "patient-profile"];
  for (const view of views) {
    const page = renderToStaticMarkup(createElement(DashboardShell, { view }));
    const navs = [...page.matchAll(/<nav aria-label="Main navigation"[\s\S]*?<\/nav>/g)];
    assert.equal(navs.length, 2);
    for (const [nav] of navs) {
      const secondary = view === "dashboard"
        ? ["#additional-tools", "#health-information-heading"]
        : ["/medsafe", "/navigator", "/#health-information-heading"];
      assert.deepEqual(hrefs(nav), [...primaryRoutes, ...secondary], view);
      assert.doesNotMatch(nav, /Handoff Intelligence|Continuity Passport|Planned modules/);
      if (view !== "dashboard" && view !== "patient-profile") {
        assert.equal([...nav.matchAll(/aria-current="page"/g)].length, 1, view);
      }
    }
  }
});

test("supporting links, all patient editors, and the reset control remain reachable", () => {
  const page = renderToStaticMarkup(createElement(Home));
  const tools = page.match(/<section id="additional-tools"[\s\S]*?<\/section>/)?.[0];
  assert.ok(tools);
  assert.deepEqual(hrefs(tools), ["/medsafe", "/navigator"]);
  assert.match(tools, /Planned features[\s\S]*Patients directory[\s\S]*Reports/);
  assert.match(page, /href="\/patients\/DEMO-001"[^>]*>View Patient Profile/);
  assert.match(page, /id="healthcare-barriers"/);
  for (const label of ["Add Condition", "Add Medication", "Add Allergy", "Add Barrier", "Clear Demo Data"]) {
    assert.ok(page.includes(label), label);
  }
  assert.match(page, /Synthetic Demo — Not for Clinical Use\./);
});
