const supplyStatuses = {
  planning: {
    kind: "planning",
    label: "Supply planning",
    message: "Your reported supply is above the 7-day planning threshold. Continue arranging medication access as needed.",
    icon: "◷",
    style: "border-teal-200 bg-teal-50",
  },
  low: {
    kind: "low",
    label: "Supply running low",
    message: "Your reported medication supply may run low soon. Contact your pharmacy or healthcare professional to plan ahead.",
    icon: "!",
    style: "border-amber-300 bg-amber-50",
  },
  possiblyExhausted: {
    kind: "possibly-exhausted",
    label: "Supply may be exhausted",
    message: "Your reported supply does not cover one full day at the entered usage rate. Contact your pharmacy or healthcare professional promptly for guidance.",
    icon: "!!",
    style: "border-rose-300 bg-rose-50",
  },
  unknown: {
    kind: "unknown",
    label: "Supply status unknown",
    message: "Enter your remaining medication quantity and daily use to estimate your supply.",
    icon: "?",
    style: "border-slate-200 bg-white",
  },
} as const;

export function getMedicationSupplyStatus(fullDays: bigint | undefined) {
  if (fullDays === undefined || fullDays < BigInt(0)) return supplyStatuses.unknown;
  if (fullDays === BigInt(0)) return supplyStatuses.possiblyExhausted;
  if (fullDays <= BigInt(7)) return supplyStatuses.low;
  return supplyStatuses.planning;
}
