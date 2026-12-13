// Stethy is RENEW's helper. It answers questions about the person's records (through askRenew),
// explains medical words, and helps people find their way around the app. Like Ask RENEW, it does not
// use an AI model: navigation answers come from the lists below, so they always match the real app.

import { askRenew, type AskAnswer } from "./ask-renew.ts";
import type { RecordAnalysis } from "./record-analysis.ts";
import { checkSafety } from "./safety-guard.ts";

export type StethyAnswer = AskAnswer & {
  /** The sidebar link to light up, so the person can see where to go. */
  highlight?: string;
  /** Set when the safety check answered instead: the reply is shown with emphasis. */
  safety?: "emergency" | "medical-advice";
};

export type StethyPage = { href: string; title: string; view: string; what: string; tip: string; keywords: RegExp };

export const stethyPages: readonly StethyPage[] = [
  { href: "/", view: "dashboard", title: "Home", keywords: /\b(?:home|dashboard|main page|start page|front page)\b/,
    what: "Home shows your records at a glance: how many discrepancies are open, your medications, and your profile.",
    tip: "This is Home. The numbers up top show what needs your attention. Your profile, with your name and date of birth, is under Manage My Information." },
  { href: "/handoff-intelligence", view: "handoff-intelligence", title: "My Documents",
    keywords: /\b(?:my documents|documents?|uploads?|papers?|paperwork|files?|pdfs?|records library|saved records|scans?)\b/,
    what: "My Documents is where you upload your medical papers. RENEW reads each one and adds it to your records.",
    tip: "This is My Documents. Choose your medical papers or photos, then press \"Read all and add to my records\". RENEW checks them against each other for you." },
  { href: "/discrepancies", view: "discrepancies", title: "My Discrepancies",
    keywords: /\b(?:my discrepancies|discrepanc\w*|conflicts?|disagree\w*|mismatch\w*|differences?)\b/,
    what: "My Discrepancies shows every place your records disagree, like two different doses for the same medicine, with the exact lines from each document.",
    tip: "This is My Discrepancies. Start with the high-priority ones. Under each one you can set a status; marking it resolved asks for a short note about who confirmed it." },
  { href: "/whats-missing", view: "whats-missing", title: "What's Missing?",
    keywords: /\b(?:what'?s missing|missing|gaps?|care gaps?)\b/,
    what: "What's Missing? lists care your conditions and medicines usually need that is not found in your records, like an A1c test for diabetes.",
    tip: "This is What's Missing?. Each gap explains why RENEW flagged it. \"Missing\" means not found in your papers; it may exist somewhere else, so ask your care team." },
  { href: "/my-health", view: "my-health", title: "My Health",
    keywords: /\b(?:my health|health summary|medication list|med list|conditions list|allergies list|lab trends?)\b/,
    what: "My Health is your health summary: conditions, medications, allergies, and lab trends, built from all your records.",
    tip: "This is My Health. It brings together your conditions, medicines, allergies, and lab results from every document you added." },
  { href: "/journey", view: "journey", title: "My Healthcare Journey",
    keywords: /\b(?:journey|timeline|history over time|what happened when)\b/,
    what: "My Healthcare Journey puts your records on a timeline, so you can see what changed and when.",
    tip: "This is My Healthcare Journey. Scroll through your records in date order to see how your care changed over time." },
  { href: "/visit-prep", view: "visit-prep", title: "Doctor Visit Prep",
    keywords: /\b(?:visit prep|doctor visit|appointments?|questions? (?:for|to ask) my doctor|prepare|preparing)\b/,
    what: "Doctor Visit Prep builds a list of questions for your next appointment from your discrepancies and care gaps. You can add your own too.",
    tip: "This is Doctor Visit Prep. RENEW already added questions from your records. Add your own, then print the list or bring your phone to the visit." },
  { href: "/medbridge", view: "medbridge", title: "Health Passport",
    keywords: /\b(?:health passport|passport|share|sharing|print|printable|summary for (?:my )?doctor)\b/,
    what: "Health Passport is a one-page summary of your health you can print or download and hand to any new doctor or pharmacist.",
    tip: "This is your Health Passport. It shows what is confirmed and what still needs checking. Download or print it to bring to your next appointment." },
];

type Task = { pattern: RegExp; lines: string[]; href: string; label: string };

const tasks: readonly Task[] = [
  { pattern: /\b(?:upload|add|scan|load|put in)\b.*\b(?:documents?|records?|papers?|paperwork|files?|pdfs?|photos?|pictures?)\b|\bupload\w*\b/,
    lines: ["Here's how to add your papers:", "1. Go to My Documents.", "2. Press \"Choose medical record files\" and pick your PDFs or photos.",
      "3. Press \"Read all and add to my records\". RENEW reads each one and tells you when they're all in."],
    href: "/handoff-intelligence", label: "Take me to My Documents" },
  { pattern: /\bcompare\b|\bside by side\b/,
    lines: ["RENEW compares all your documents for you. Once they're added in My Documents, every place they disagree shows up in My Discrepancies, with both sources side by side."],
    href: "/discrepancies", label: "Take me to My Discrepancies" },
  { pattern: /\b(?:resolve|resolved|close|mark|fix|dismiss|clear)\b.*\bdiscrepanc\w*|\bdiscrepanc\w*\b.*\b(?:resolve|resolved|close|mark|fix|status)\b/,
    lines: ["To update a discrepancy, open My Discrepancies and choose a status under it.",
      "To mark it resolved, RENEW asks for a short note, like \"Pharmacist confirmed 10 mg is correct\". That way nothing gets closed by accident."],
    href: "/discrepancies", label: "Take me to My Discrepancies" },
  { pattern: /\b(?:print|download|share|send|give|bring|show)\b.*\b(?:doctor|provider|pharmacist|nurse|clinic|passport|summary)\b/,
    lines: ["Your Health Passport is made for that. It's a one-page summary of your health that you can download or print and hand to any doctor or pharmacist."],
    href: "/medbridge", label: "Take me to my Health Passport" },
  { pattern: /\b(?:prepare|prep|get ready)\b.*\b(?:visit|appointment|doctor)\b/,
    lines: ["Doctor Visit Prep builds your question list for you, using your discrepancies and care gaps. You can add your own questions and print the list."],
    href: "/visit-prep", label: "Take me to Doctor Visit Prep" },
  { pattern: /\b(?:my name|date of birth|birthday|dob|my profile|edit (?:my )?profile)\b/,
    lines: ["Your name comes from when you signed up. To change it or add your date of birth, go to Home, find your profile under Manage My Information, and choose \"Edit profile\"."],
    href: "/", label: "Take me Home" },
  { pattern: /\b(?:remove|delete)\b.*\b(?:a|one|this|that|the)\s+(?:document|record|file|paper)\b/,
    lines: ["In My Documents, scroll to \"My Saved Records\" and press \"Remove\" next to the one you want to take out."],
    href: "/handoff-intelligence", label: "Take me to My Documents" },
  { pattern: /\b(?:clear|delete|erase|remove|reset|wipe)\b.*\b(?:data|everything|all|information|info|all (?:my )?records)\b/,
    lines: ["Scroll to the bottom of Home and use \"Clear Saved Data\" under \"Start over\". It removes your records and notes from this browser.",
      "Your account stays, so you can still log in."],
    href: "/", label: "Take me to Home" },
  { pattern: /\b(?:log ?out|sign ?out|log off)\b/,
    lines: ["Press \"Log out\" at the top right of any page. Your records stay saved in this browser for next time."],
    href: "", label: "" },
];

/** Questions about the person's own records ("Where is my next appointment?") are answered from the records, not by navigating. */
const aboutMyRecords = /\bmy (?:next |last |latest |recent |current )?(?:appointments?|medications?|meds|medicines?|labs?|lab results?|results?|allergies|doses?|diagnos\w*|conditions?|blood pressure|a1c|vaccines?)\b/;

const navigationVerbs = /\b(?:take me|go to|go back to|go|open|show me|bring me|navigate|get to|where(?:'s| is| are| can i find| do i find| do i see)?|how do i (?:find|get to|see)|find)\b/;

function words(question: string) {
  return question.toLowerCase().replace(/[“”"‘’]/g, "").replace(/[^a-z0-9'\s/-]/g, " ").replace(/\s+/g, " ").trim();
}

function guide(lines: string[], href?: string, label?: string): StethyAnswer {
  return { lines, sources: [], uncertainty: "", links: href && label ? [{ label, href }] : [], highlight: href || undefined };
}

export function stethyPageFor(view: string | undefined) {
  return stethyPages.find((page) => page.view === view);
}

/** What Stethy says when it opens, or when the person moves to a new page with the chat open. */
export function stethyGreeting(view: string | undefined, firstTime: boolean): StethyAnswer {
  const page = stethyPageFor(view);
  const hello = firstTime
    ? ["Hi, I'm Stethy! I'm here to help you understand your medical records and find your way around RENEW."]
    : [];
  return guide([
    ...hello,
    ...(page ? [page.tip] : []),
    ...(firstTime ? ["Ask me about your records, what a medical word means, or where to find something."] : []),
  ]);
}

const intro = [
  "I'm Stethy, your RENEW helper. I can:",
  "• Answer questions about your records, like \"What medications am I taking?\"",
  "• Explain medical words, like \"What does HTN mean?\"",
  "• Help you find things, like \"Where do I upload my papers?\"",
  "I only use what's in your documents, and I'll tell you when I'm not sure.",
];

export function askStethy(question: string, analysis: RecordAnalysis | undefined, view?: string): StethyAnswer {
  const text = words(question);
  if (!text) return guide(["Type a question and I'll do my best to help."]);

  // Stethy never diagnoses or recommends treatment, and points to 911 in an emergency. This comes before everything else.
  const safety = checkSafety(question);
  if (safety) {
    return safety.kind === "emergency"
      ? { ...guide(safety.lines), safety: "emergency" }
      : { ...guide(safety.lines, "/visit-prep", "Add it to Doctor Visit Prep"), safety: "medical-advice" };
  }

  if (/^(?:hi|hello|hey|hiya|good (?:morning|afternoon|evening)|yo)\b/.test(text) && text.split(" ").length <= 4) {
    return guide(["Hi there! What can I help you with?", "You can ask about your records, a medical word, or where to find something."]);
  }
  if (/\b(?:thanks|thank you|thx|appreciate it)\b/.test(text)) return guide(["You're welcome! I'm right here if you need anything else."]);
  if (/\b(?:who are you|what are you|what can you do|what do you do|how can you help|your name)\b/.test(text) || /^help\b/.test(text)) return guide(intro);

  if (/\b(?:what is this page|what page is this|where am i|what can i do here|this page|what is this)\b/.test(text)) {
    const page = stethyPageFor(view);
    return page ? guide([page.tip]) : guide(intro);
  }

  const task = tasks.find(({ pattern }) => pattern.test(text));
  if (task) return guide(task.lines, task.href, task.label);

  if (navigationVerbs.test(text) && !aboutMyRecords.test(text)) {
    const page = stethyPages.find(({ keywords }) => keywords.test(text));
    if (page) return guide([page.what], page.href, `Take me to ${page.title}`);
  }

  const answer = askRenew(question, analysis);
  return { ...answer, highlight: answer.links[0]?.href };
}
