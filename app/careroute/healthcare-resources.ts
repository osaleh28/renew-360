import { validateZipCode } from "./browser-location.ts";

type Resource = { name: string; description: string; href: string; acceptsZip?: boolean };

const healthCenters: Resource = {
  name: "HRSA Find a Health Center",
  description: "Search for community health centers and ask about primary care or medication access support.",
  href: "https://findahealthcenter.hrsa.gov/",
  acceptsZip: true,
};
const localHelp: Resource = {
  name: "211 Local Assistance",
  description: "Find your local 211 and ask about community services that may be available in your area.",
  href: "https://211.org/get-help-0",
};
const medicaidCoverage: Resource = {
  name: "Medicaid and CHIP Coverage",
  description: "Contact your state Medicaid program or plan for its provider directory and ask the clinic to confirm coverage.",
  href: "https://www.healthcare.gov/medicaid-chip/getting-medicaid-chip/",
};

const drugCostHelp: Resource = {
  name: "Medicare Help with Drug Costs",
  description: "Learn about prescription cost assistance, including Extra Help for people with Medicare.",
  href: "https://www.medicare.gov/basics/costs/help/drug-costs",
};
const medicaidTransportation: Resource = {
  name: "Medicaid Transportation Information",
  description: "Learn about Medicaid transportation and ask your state program which options may apply.",
  href: "https://www.medicaid.gov/medicaid/benefits/assurance-of-transportation",
};

export const resourceFinderCategories = {
  "low-cost": { label: "Free or low-cost clinics", search: "clinics" },
  medicaid: { label: "Clinics that may accept Medicaid", search: "clinics" },
  pharmacy: { label: "Pharmacy assistance", search: "pharmacies" },
  transportation: { label: "Transportation assistance", search: undefined },
} as const;

export type ResourceFinderCategory = keyof typeof resourceFinderCategories;

const finderResources: Record<ResourceFinderCategory, readonly Resource[]> = {
  "low-cost": [healthCenters, localHelp],
  medicaid: [healthCenters, medicaidCoverage],
  pharmacy: [healthCenters, drugCostHelp],
  transportation: [medicaidTransportation, { ...localHelp, description: "Ask your local 211 about transportation assistance for healthcare appointments." }],
};

export function getResourceFinderLinks(category: ResourceFinderCategory, acceptedZip?: string) {
  return withZipLinks(finderResources[category], acceptedZip);
}

function withZipLinks(resources: readonly Resource[], acceptedZip?: string) {
  const zip = acceptedZip && validateZipCode(acceptedZip);
  return resources.map(({ name, description, href, acceptsZip }) => {
    let zipHref: string | undefined;
    if (zip && acceptsZip) {
      // HRSA's own GET search form submits its location field as `zip`.
      // https://data.hrsa.gov/widgets/FindAHealthCenter/en/index.html
      const url = new URL(href);
      url.searchParams.set("zip", zip);
      zipHref = url.href;
    }
    return { name, description, href, zipHref };
  });
}
