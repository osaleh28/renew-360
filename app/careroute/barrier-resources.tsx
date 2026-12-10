"use client";

import { useId, useState } from "react";
import type { Barrier } from "../components/healthcare-barrier-storage.ts";
import { getHealthcareResourceLinks } from "./healthcare-resources.ts";
import { useResourceLocation } from "./resource-location.tsx";

const linkClass = "inline-flex min-h-11 items-center rounded-md border border-teal-800 px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-50";

export function BarrierResources({ barrier, barrierLabel }: { barrier: Barrier; barrierLabel: string }) {
  const [open, setOpen] = useState(false);
  const location = useResourceLocation();
  const panelId = useId();
  const zipNoticeId = `${panelId}-zip`;
  const resources = getHealthcareResourceLinks(barrier, location?.zip);
  if (!resources.length) return null;

  return (
    <div className="mt-3 border-t border-slate-200 pt-3">
      <button type="button" className={linkClass} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
        Find Resources<span className="sr-only"> for {barrierLabel}</span>
      </button>
      <div id={panelId} hidden={!open}>
        {open && (
          <>
            <p className="mt-2 text-sm text-slate-700">Confirm listings, availability, and eligibility directly with the resource.</p>
            {resources.some(({ zipHref }) => zipHref) && (
              <p id={zipNoticeId} className="mt-2 text-sm text-slate-700">Opening with ZIP code sends your five-digit ZIP code to HRSA.</p>
            )}
            <ul className="mt-3 space-y-2">
              {resources.map(({ name, description, href, zipHref }) => (
                <li key={href} className="rounded-lg border border-slate-200 bg-white p-3">
                  <h4 className="text-sm font-semibold text-navy">{name}</h4>
                  <p className="mt-1 text-sm text-slate-700">{description}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a href={href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className={linkClass}>
                      Open website<span className="sr-only"> for {name} (new tab)</span>
                    </a>
                    {zipHref && (
                      <a href={zipHref} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" aria-describedby={zipNoticeId} className={linkClass}>
                        Open with ZIP code<span className="sr-only"> for {name} (new tab)</span>
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
