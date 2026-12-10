import type { Barrier } from "../components/healthcare-barrier-storage.ts";
import { validateZipCode } from "./browser-location.ts";
import { getHealthcareResourceCategory, type HealthcareResourceCategory } from "./healthcare-access-plan.ts";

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

const resourcesByCategory: Record<HealthcareResourceCategory, readonly Resource[]> = {
  insurance: [
    {
      name: "HealthCare.gov Plans and Prices",
      description: "Preview Marketplace coverage and get information about applying for insurance.",
      href: "https://www.healthcare.gov/see-plans/",
    },
    { ...medicaidCoverage, description: "Learn about coverage and how to apply through your state." },
  ],
  transportation: [
    {
      name: "Medicaid Transportation Information",
      description: "Learn about Medicaid transportation and ask your state program which options may apply.",
      href: "https://www.medicaid.gov/medicaid/benefits/assurance-of-transportation",
    },
    { ...localHelp, description: "Ask your local 211 about transportation assistance for healthcare appointments." },
  ],
  identification: [
    {
      name: "USAGov State Motor Vehicle Services",
      description: "Find your state agency and check how to apply for a state-issued ID.",
      href: "https://www.usa.gov/state-motor-vehicle-services",
    },
    {
      name: "USAGov Replace Lost Documents",
      description: "Find instructions for replacing IDs and other important documents.",
      href: "https://www.usa.gov/replace-vital-documents",
    },
  ],
  primaryCare: [healthCenters, localHelp],
  medication: [
    healthCenters,
    {
      name: "Medicare Help with Drug Costs",
      description: "Learn about prescription cost assistance, including Extra Help for people with Medicare.",
      href: "https://www.medicare.gov/basics/costs/help/drug-costs",
    },
  ],
};

export function getHealthcareResourceLinks(barrier: Barrier, acceptedZip?: string) {
  const category = getHealthcareResourceCategory(barrier);
  return category ? getHealthcareResourceLinksForCategory(category, acceptedZip) : [];
}

export function getHealthcareResourceLinksForCategory(category: HealthcareResourceCategory, acceptedZip?: string) {
  return withZipLinks(resourcesByCategory[category], acceptedZip);
}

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
  pharmacy: resourcesByCategory.medication,
  transportation: resourcesByCategory.transportation,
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
