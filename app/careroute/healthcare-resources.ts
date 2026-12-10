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

const resourcesByCategory: Record<HealthcareResourceCategory, readonly Resource[]> = {
  insurance: [
    {
      name: "HealthCare.gov Plans and Prices",
      description: "Preview Marketplace coverage and get information about applying for insurance.",
      href: "https://www.healthcare.gov/see-plans/",
    },
    {
      name: "Medicaid and CHIP Coverage",
      description: "Learn about coverage and how to apply through your state.",
      href: "https://www.healthcare.gov/medicaid-chip/getting-medicaid-chip/",
    },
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
  const zip = acceptedZip && validateZipCode(acceptedZip);
  return resourcesByCategory[category].map(({ name, description, href, acceptsZip }) => {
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
