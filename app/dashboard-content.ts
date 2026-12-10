export const productName = "RENEW Health";
export const productTagline = "Reclaim your health. Rebuild your future.";

export const navigationGroups = [
  {
    label: undefined,
    items: [{ view: "dashboard", href: "/", title: "Home" }],
  },
  {
    label: "My Records",
    items: [
      { view: "handoff-intelligence", href: "/handoff-intelligence", title: "My Documents" },
      { view: "discrepancies", href: "/discrepancies", title: "My Discrepancies" },
      { view: "my-health", href: "/my-health", title: "My Health" },
      { view: "journey", href: "/journey", title: "My Healthcare Journey" },
    ],
  },
  {
    label: "Prepare",
    items: [
      { view: "visit-prep", href: "/visit-prep", title: "Doctor Visit Prep" },
      { view: "medbridge", href: "/medbridge", title: "Health Passport" },
      { view: "records-request", href: "/records-request", title: "Records Request" },
    ],
  },
  {
    label: "My Plan",
    items: [
      { view: "reentry-plan", href: "/reentry-plan", title: "My Reentry Plan" },
      { view: "whats-missing", href: "/whats-missing", title: "What's Missing?" },
      { view: "careroute", href: "/careroute", title: "CareRoute" },
    ],
  },
  {
    label: undefined,
    items: [{ view: "ask", href: "/ask", title: "Ask RENEW" }],
  },
] as const;

type NavigationItem = (typeof navigationGroups)[number]["items"][number];
export const navigationItems: readonly NavigationItem[] = navigationGroups.flatMap(({ items }): readonly NavigationItem[] => items);
export type NavigationView = NavigationItem["view"];
