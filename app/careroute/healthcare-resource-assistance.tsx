"use client";

import type { HealthcareResourceCategory } from "./healthcare-access-plan.ts";
import { getHealthcareResourceLinksForCategory } from "./healthcare-resources.ts";
import { useResourceLocation } from "./resource-location.tsx";

const groups: { title: string; category: HealthcareResourceCategory }[] = [
  { title: "Clinics", category: "primaryCare" },
  { title: "Pharmacies and prescription help", category: "medication" },
  { title: "Transportation assistance", category: "transportation" },
  { title: "Insurance assistance", category: "insurance" },
  { title: "Identification assistance", category: "identification" },
];
const linkClass = "inline-flex min-h-11 items-center font-semibold text-teal-800 underline";

export function HealthcareResourceAssistance() {
  const zip = useResourceLocation()?.zip;
  return (
    <section aria-labelledby="healthcare-help-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
      <h2 id="healthcare-help-heading" className="text-xl font-bold text-navy sm:text-2xl">Need help finding healthcare?</h2>
      <p className="mt-2 text-sm text-slate-700">Ask each provider or program about services, availability, and eligibility.</p>
      {zip && <p id="healthcare-help-zip" className="mt-2 text-sm text-slate-700">Opening a link with ZIP code shares it with HRSA.</p>}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {groups.map(({ category, title }) => (
          <details key={category} className="min-w-0 rounded-lg border border-slate-200 px-3 text-sm">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold text-navy">{title}</summary>
            <ul className="pb-2">
              {getHealthcareResourceLinksForCategory(category, zip).map(({ name, href, zipHref }) => (
                <li key={href} className="flex flex-wrap items-center gap-x-3">
                  <a href={href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className={linkClass}>
                    {name}<span className="sr-only"> (new tab)</span>
                  </a>
                  {zipHref && <a href={zipHref} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
                    aria-describedby="healthcare-help-zip" className={linkClass}>
                    Open with ZIP code<span className="sr-only"> on {name} (new tab)</span>
                  </a>}
                </li>
              ))}
              {category === "medication" && (
                <li><a href="#careroute-location-heading" className={linkClass}>Find nearby pharmacies with optional location sharing</a></li>
              )}
            </ul>
          </details>
        ))}
      </div>
      <a href="#careroute-location-heading" className={`mt-2 text-sm ${linkClass}`}>Use a ZIP code or current location (optional)</a>
    </section>
  );
}
