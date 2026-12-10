export const productName = "RENEW Health";
export const productTagline = "Bridging the gaps between medical records.";

export const primarySections = [
  { view: "dashboard", href: "/", title: "Dashboard" },
  {
    view: "handoff-intelligence",
    href: "/handoff-intelligence",
    title: "Compare",
  },
  {
    view: "careroute",
    href: "/careroute",
    title: "CareRoute",
    description: "Review possible differences and find healthcare resources.",
  },
  {
    view: "medbridge",
    href: "/medbridge",
    title: "Health Passport",
    description: "Prepare for an appointment and print your health information.",
  },
] as const;

export const additionalTools = [
  { href: "/medsafe", view: "medsafe", title: "MedSafe", description: "Review your medication list and track your reported supply." },
  { href: "/navigator", view: "navigator", title: "RENEW Navigator", description: "Explore questions about your records, appointments, and healthcare access." },
] as const;
