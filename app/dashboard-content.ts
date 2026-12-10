export const productName = "RENEW Health";
export const productTagline = "Bridging the gaps in healthcare transitions.";

export const primaryJourney = [
  {
    view: "handoff-intelligence",
    href: "/handoff-intelligence",
    title: "Compare My Records",
    description: "Compare two records for differences to review.",
  },
  {
    view: "careroute",
    href: "/careroute",
    title: "My Next Steps",
    description: "Review possible differences and find healthcare resources.",
  },
  {
    view: "medbridge",
    href: "/medbridge",
    title: "My Health Summary",
    description: "Prepare for an appointment and print your health information.",
  },
] as const;

export const additionalTools = [
  { href: "/medsafe", view: "medsafe", title: "MedSafe", description: "Review your medication list and track your reported supply." },
  { href: "/navigator", view: "navigator", title: "RENEW Navigator", description: "Explore questions about your records, appointments, and healthcare access." },
] as const;
