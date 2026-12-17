import { formatRecordDate, type Discrepancy, type ProfileEntry, type RecordAnalysis } from "../../src/lib/record-analysis.ts";
import { recordDetailLabels, type RecordDetailCategory } from "../../src/lib/record-details.ts";
import { getDiscrepancyStatus, type DiscrepancyReviews } from "../records/record-library.ts";
import { hasNextVisit, type NextVisit } from "../visit-prep/visit-prep-data.ts";

// The Health Passport keeps three kinds of information apart, so nobody mistakes a record's claim for a confirmed fact:
// confirmed with a care team, unresolved (the records disagree), and found in the records without any conflict.

export type PassportVerification = "confirmed" | "unresolved" | "from-records";

export const passportVerificationLabels: Record<PassportVerification, string> = {
  confirmed: "Confirmed with care team",
  unresolved: "Unresolved — records disagree",
  "from-records": "From my records",
};

export type PassportEntry = { label: string; detail?: string; verification: PassportVerification; source: string; note?: string };
export type PassportSection = { title: string; entries: PassportEntry[] };

function relatedDiscrepancies(entry: ProfileEntry, discrepancies: readonly Discrepancy[]) {
  const label = entry.label.toLowerCase();
  return discrepancies.filter(({ title, explanation }) => title.toLowerCase().includes(label) || explanation.toLowerCase().includes(label));
}

function toEntry(entry: ProfileEntry, discrepancies: readonly Discrepancy[], reviews: DiscrepancyReviews): PassportEntry {
  const related = relatedDiscrepancies(entry, discrepancies);
  const statuses = related.map(({ id }) => getDiscrepancyStatus(reviews, id));
  const verification: PassportVerification = !related.length ? "from-records"
    : statuses.every((status) => status === "resolved-confirmed") ? "confirmed" : "unresolved";
  const note = verification === "unresolved" ? related.find(({ id }) => getDiscrepancyStatus(reviews, id) !== "resolved-confirmed")?.title
    : verification === "confirmed" ? related.map(({ id }) => reviews[id]?.note).find(Boolean) : undefined;
  return {
    label: entry.label,
    detail: entry.detail,
    verification,
    source: `${entry.last.documentName}, ${formatRecordDate(entry.last.date)}`,
    ...(note ? { note } : {}),
  };
}

const detailOrder: readonly RecordDetailCategory[] = ["surgical-history", "immunizations", "providers", "appointments", "treatment-plan"];

/** Medical history, providers and plans from the records, each line once, with the document it came from. */
function detailEntries({ profile }: RecordAnalysis, category: RecordDetailCategory): PassportEntry[] {
  const seen = new Set<string>();
  return profile.details.filter((detail) => {
    const key = detail.text.toLowerCase();
    if (detail.category !== category || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map((detail) => ({ label: detail.text, verification: "from-records", source: `${detail.documentName}, ${formatRecordDate(detail.date)}` }));
}

export function buildPassportSections(analysis: RecordAnalysis, reviews: DiscrepancyReviews): PassportSection[] {
  const { profile, discrepancies, labTrends } = analysis;
  const current = (entries: readonly ProfileEntry[]) => entries.filter(({ status }) => status === "in-latest");
  const sections: PassportSection[] = [
    { title: "Medications", entries: current(profile.medications).map((entry) => toEntry(entry, discrepancies, reviews)) },
    { title: "Earlier medications to ask about", entries: profile.medications.filter(({ status }) => status === "not-in-latest").map((entry) => toEntry(entry, discrepancies, reviews)) },
    { title: "Conditions", entries: profile.conditions.map((entry) => toEntry(entry, discrepancies, reviews)) },
    {
      title: "Allergies",
      entries: profile.allergies.length ? profile.allergies.map((entry) => toEntry(entry, discrepancies, reviews))
        : profile.noKnownAllergies ? [{ label: "No known allergies", verification: "from-records", source: `${profile.noKnownAllergies.documentName}, ${formatRecordDate(profile.noKnownAllergies.date)}` }] : [],
    },
    {
      title: "Recent results",
      entries: labTrends.map((trend) => {
        const latest = trend.results.at(-1)!;
        const earlier = trend.results.slice(0, -1).map((result) => `${result.value} (${formatRecordDate(result.date)})`);
        return {
          label: trend.label, detail: `${latest.value}${latest.status === "high" || latest.status === "low" ? ` (${latest.status})` : ""}`,
          verification: "from-records" as const, source: `${latest.documentName}, ${formatRecordDate(latest.date)}`,
          ...(earlier.length ? { note: `Earlier: ${earlier.join(", ")}` } : {}),
        };
      }),
    },
    ...detailOrder.map((category) => ({ title: recordDetailLabels[category], entries: detailEntries(analysis, category) })),
  ];
  return sections.filter(({ entries }) => entries.length);
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

function nextVisitHtml({ appointment, questions }: NextVisit) {
  const details = [appointment.date && formatRecordDate(appointment.date), appointment.provider?.trim(), appointment.reason?.trim()].filter(Boolean) as string[];
  return `<h2>My next visit</h2>${details.length ? `<p><strong>${escapeHtml(details.join(" · "))}</strong></p>` : ""}
${questions.length ? `<p>Questions I want to ask:</p><ol>${questions.map((question) => `<li>${escapeHtml(question.text)}${question.answer ? `<br><small><strong>Answer:</strong> ${escapeHtml(question.answer)}</small>` : ""}</li>`).join("")}</ol>` : ""}`;
}

/** A standalone page the patient can save and open without RENEW. */
export function buildPassportHtml(patientName: string, sections: readonly PassportSection[], entered: readonly { title: string; items: readonly string[] }[], generatedOn: string, nextVisit?: NextVisit) {
  const list = (entries: readonly PassportEntry[]) => entries.map((entry) => `<li><strong>${escapeHtml(entry.label)}</strong>${entry.detail ? ` ${escapeHtml(entry.detail)}` : ""}
  <br><span class="tag tag-${entry.verification}">${escapeHtml(passportVerificationLabels[entry.verification])}</span> <small>Source: ${escapeHtml(entry.source)}</small>${entry.note ? `<br><small>${escapeHtml(entry.note)}</small>` : ""}</li>`).join("\n");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Health Passport${patientName ? ` · ${escapeHtml(patientName)}` : ""}</title>
<style>body{font:15px/1.45 system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;color:#111}h1{margin-bottom:4px}h2{border-bottom:1px solid #999;padding-bottom:2px;margin-top:24px}
ul{padding-left:18px}li{margin:8px 0}.tag{display:inline-block;font-size:12px;font-weight:600;border:1px solid #777;border-radius:999px;padding:0 8px}
.tag-unresolved{border-color:#b45309;color:#92400e}.tag-confirmed{border-color:#166534;color:#166534}.note{border:1px solid #999;padding:8px 12px;border-radius:8px}</style></head>
<body><h1>Health Passport</h1><p>${patientName ? `${escapeHtml(patientName)} · ` : ""}Generated ${escapeHtml(generatedOn)} with RENEW 360</p>
<p class="note">Built from documents I uploaded. Items marked <strong>Unresolved</strong> are places my records disagree. Only items marked <strong>Confirmed with care team</strong> were checked by a professional. RENEW 360 is a demonstration and is not clinically validated.</p>
${sections.map(({ title, entries }) => `<h2>${escapeHtml(title)}</h2><ul>${list(entries)}</ul>`).join("\n")}
${nextVisit && hasNextVisit(nextVisit) ? nextVisitHtml(nextVisit) : ""}
${entered.filter(({ items }) => items.length).map(({ title, items }) => `<h2>${escapeHtml(title)} (I entered)</h2><ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`).join("\n")}
</body></html>`;
}
