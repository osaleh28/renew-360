export const productName = "RENEW 360";
export const productTagline = "Reclaim Your Health. Rebuild Your Future";

export const navigationGroups = [
  {
    label: undefined,
    items: [{ view: "dashboard", href: "/", title: "Home" }],
  },
  {
    label: "My Records",
    items: [
      { view: "handoff-intelligence", href: "/my-documents", title: "My Documents" },
      { view: "discrepancies", href: "/my-discrepancies", title: "My Discrepancies" },
      { view: "my-health", href: "/my-health", title: "My Health" },
    ],
  },
  {
    label: "Prepare",
    items: [
      { view: "visit-prep", href: "/doctor-visit-prep", title: "Doctor Visit Prep" },
      { view: "medbridge", href: "/health-passport", title: "Health Passport" },
    ],
  },
] as const;

type NavigationItem = (typeof navigationGroups)[number]["items"][number];
export const navigationItems: readonly NavigationItem[] = navigationGroups.flatMap(({ items }): readonly NavigationItem[] => items);
export type NavigationView = NavigationItem["view"];
