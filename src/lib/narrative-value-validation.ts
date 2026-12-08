import { narrativeDemoFindings } from "../data/narrative-demo.ts";
import type { AiExtractedMedicalItem } from "./ai-medical-extraction.ts";

export type NarrativeValueReviewReason = "incomplete-interpretation" | "uncertain-interpretation";

type ValueDecision = { status: "accepted"; value: string }
  | { status: "review"; reason: NarrativeValueReviewReason }
  | { status: "rejected" };

type FollowUp = {
  destination: "primary-care" | "fictional-clinic";
  action?: "visit" | "call";
  purpose?: "confirm-appointment";
  timingDays?: number;
};

const alternateConditionNames = new Map([
  ["migraines", "migraine"],
  ["gerd", "gastroesophageal reflux disease"],
  ["gastroesophageal reflux disease (gerd)", "gastroesophageal reflux disease"],
  ["gerd (gastroesophageal reflux disease)", "gastroesophageal reflux disease"],
]);

const smallNumbers = new Map([["one", 1], ["two", 2], ["three", 3], ["fourteen", 14]]);
// Parse the action and timing independently while keeping the fixture's destinations and purpose explicit.
const primaryCare = "(?:(?:a|the|their|your) )?(?:primary care(?: provider)?|pcp)";
const visit = "(?:visit|appointment|follow up(?: appointment| visit)?)";
const clinic = "(?:the )?(?:fictional )?clinic";
const confirmation = "confirm (?:(?:the|their|your) )?appointment";
const primaryCareVisit = new RegExp(`^(?:${primaryCare} ${visit}|(?:${visit}(?: with| at)?|see) ${primaryCare})$`);
const primaryCareOnly = new RegExp(`^${primaryCare}$`);
const clinicContact = new RegExp(`^(call|phone|telephone|contact)(?: to)? ${clinic}(?: (to ${confirmation}|for appointment confirmation|to confirm))?$`);
const clinicConfirmation = new RegExp(`^${confirmation} (?:with|at) ${clinic}( by phone)?$`);

function readFollowUp(value: string): FollowUp | undefined {
  const normalized = value.replace(/\bfollow-up\b/g, "follow up").replace(/\.$/, "").replace(/ \((in [^()]+)\)$/, " $1");
  const leadingTiming = /^in (\d{1,3}|one|two|three|fourteen) (days?|weeks?),? /.exec(normalized);
  const trailingTiming = / in (\d{1,3}|one|two|three|fourteen) (days?|weeks?)$/.exec(normalized);
  if (leadingTiming && trailingTiming) return undefined;

  const timing = leadingTiming ?? trailingTiming;
  const timingDays = timing
    ? (smallNumbers.get(timing[1]) ?? Number(timing[1])) * (timing[2].startsWith("week") ? 7 : 1)
    : undefined;
  const actionText = leadingTiming ? normalized.slice(leadingTiming[0].length) : normalized.slice(0, trailingTiming?.index);

  if (primaryCareVisit.test(actionText)) return { destination: "primary-care", action: "visit", timingDays };
  if (primaryCareOnly.test(actionText)) return { destination: "primary-care", timingDays };

  const contact = clinicContact.exec(actionText);
  if (contact) {
    return {
      destination: "fictional-clinic", action: contact[1] === "contact" ? undefined : "call",
      purpose: contact[2] && contact[2] !== "to confirm" ? "confirm-appointment" : undefined, timingDays,
    };
  }
  const confirm = clinicConfirmation.exec(actionText);
  if (confirm) {
    return { destination: "fictional-clinic", action: confirm[1] ? "call" : undefined, purpose: "confirm-appointment", timingDays };
  }
}

function interpretFollowUp(value: string, documentedValues: readonly string[]): ValueDecision {
  const proposed = readFollowUp(value);
  if (!proposed) return { status: "rejected" };

  for (const value of documentedValues) {
    const documented = readFollowUp(value);
    if (!documented || documented.destination !== proposed.destination) continue;
    if ((proposed.action !== undefined && proposed.action !== documented.action) ||
        (proposed.timingDays !== undefined && proposed.timingDays !== documented.timingDays) ||
        (proposed.purpose !== undefined && proposed.purpose !== documented.purpose)) continue;

    if (proposed.action !== documented.action || proposed.timingDays !== documented.timingDays ||
        proposed.purpose !== documented.purpose) return { status: "review", reason: "incomplete-interpretation" };
    return { status: "accepted", value };
  }
  return { status: "rejected" };
}

export function interpretNarrativeDemoValue(
  category: AiExtractedMedicalItem["category"], text: string, sourceText: string,
): ValueDecision {
  const value = text.trim().replace(/\s+/g, " ").toLowerCase();
  const documentedValues = narrativeDemoFindings
    .filter((finding) => finding.category === category && finding.sourceText === sourceText)
    .map((finding) => finding.text);
  if (documentedValues.includes(value)) return { status: "accepted", value: text };

  if (category === "conditions") {
    const condition = value.replace(/\.$/, "");
    const term = /\bhistory of\b/i.test(sourceText)
      ? condition.replace(/^(?:history of |hx of |h\/o )/, "").replace(/ history$/, "")
      : condition;
    const uncertain = term.startsWith("possible ");
    const name = uncertain ? term.slice("possible ".length) : term;
    const canonical = alternateConditionNames.get(name) ?? name;
    if (documentedValues.includes(canonical)) {
      return uncertain ? { status: "review", reason: "uncertain-interpretation" } : { status: "accepted", value: canonical };
    }
  }

  if (category === "follow-up") return interpretFollowUp(value, documentedValues);

  // A named medication with omitted regimen details can be reviewed. Any proposed dose or frequency still needs an exact match.
  if (category === "medications" && documentedValues.some((documented) => documented.startsWith(`${value} `)) && !value.includes(" ")) {
    return { status: "review", reason: "incomplete-interpretation" };
  }
  return { status: "rejected" };
}
