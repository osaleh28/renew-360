import Link from "next/link";
import type { ReactNode } from "react";
import type { Discrepancy, DiscrepancyCategory, DiscrepancyPriority, RecordAnalysis } from "@/src/lib/record-analysis";
import { formatRecordDate } from "@/src/lib/record-analysis";
import { yourListDocumentId } from "@/src/lib/your-list-check";
import { BrandMark } from "../components/brand-logo";

// A one-page summary at the top of My Discrepancies: the counts, then the open items with what each
// record says, side by side. The full cards with sources, questions and status follow below.

const shownItems = 5;

const icon = (path: ReactNode, tone: string) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
    className={`mt-0.5 size-6 shrink-0 ${tone}`}>{path}</svg>
);

const categoryIcons: Record<DiscrepancyCategory, (tone: string) => ReactNode> = {
  // Alert circle
  allergies: (tone) => icon(<><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5" /><path d="M12 16.5h.01" /></>, tone),
  // Pill
  medications: (tone) => icon(<><rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-45 12 12)" /><path d="m8.5 8.5 7 7" /></>, tone),
  // Clipboard
  diagnoses: (tone) => icon(<><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1" /><path d="M9 10h6M9 14h6M9 18h3" /></>, tone),
  // Flask
  labs: (tone) => icon(<><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3" /><path d="M7.5 15h9" /></>, tone),
  // Calendar with clock
  "follow-up": (tone) => icon(<><path d="M20 11V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h6" /><path d="M8 2v4M15 2v4M3 9h17" /><circle cx="17.5" cy="17.5" r="4" /><path d="M17.5 15.8v1.9l1.2 1" /></>, tone),
};

const priorityLine: Record<DiscrepancyPriority, { text: string; tone: string; iconTone: string }> = {
  high: { text: "High priority · Verify with a clinician", tone: "text-rose-700", iconTone: "text-rose-600" },
  medium: { text: "Review with your care team", tone: "text-amber-800", iconTone: "text-amber-700" },
  routine: { text: "Routine · Mention at your next visit", tone: "text-slate-700", iconTone: "text-slate-500" },
};

function sourceLine(source: Discrepancy["sources"][number]) {
  const where = source.documentId === yourListDocumentId ? source.documentName : `${source.documentName} (${formatRecordDate(source.date)})`;
  return { where, what: source.sourceText.replace(/^[-•*]\s*/, "") };
}

function Stat({ label, value, tone = "text-navy" }: { label: string; value: number; tone?: string }) {
  return (
    <div>
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className={`mt-1 font-display text-3xl font-bold ${tone}`}>{value}</dd>
    </div>
  );
}

export function IntegrityReport({ analysis, open, resolved, usesSample }: {
  analysis: RecordAnalysis;
  /** Open discrepancies, highest priority first. */
  open: readonly Discrepancy[];
  resolved: number;
  usesSample: boolean;
}) {
  const providers = new Set(analysis.profile.details.filter(({ category }) => category === "providers").map(({ text }) => text.toLowerCase())).size;
  const high = open.filter(({ priority }) => priority === "high").length;

  return (
    <section aria-labelledby="integrity-report-heading" className="rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm sm:p-7">
      <header className="flex items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-navy"><BrandMark idPrefix="integrity-report" /></span>
        <div className="min-w-0">
          <h2 id="integrity-report-heading" className="text-xl font-bold text-navy">RENEW 360</h2>
          <p className="text-slate-700">Medical Record Integrity Report</p>
        </div>
      </header>
      <p className="mt-3 text-sm text-slate-600">
        {usesSample ? "Demonstration · Fictional sample records" : "Built from the records you uploaded"} · Needs review by a healthcare professional
      </p>

      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-slate-200 pt-5">
        <Stat label="Records analyzed" value={analysis.records.length} />
        <Stat label="Healthcare providers" value={providers} />
        <Stat label="Potential discrepancies" value={open.length} tone={open.length ? "text-amber-800" : "text-navy"} />
        <Stat label="Priority review items" value={high} tone={high ? "text-rose-700" : "text-navy"} />
      </dl>
      {resolved > 0 && <p className="mt-3 text-sm text-teal-900">{resolved} already resolved with a healthcare professional.</p>}

      {open.length > 0 && (
        <div className="mt-6">
          <h3 className="text-lg font-bold text-navy">Discrepancies identified</h3>
          <ul className="mt-2 divide-y divide-slate-200">
            {open.slice(0, shownItems).map((discrepancy) => {
              const line = priorityLine[discrepancy.priority];
              return (
                <li key={discrepancy.id} className="flex gap-3 py-4">
                  {categoryIcons[discrepancy.category](line.iconTone)}
                  <div className="min-w-0">
                    <a href={`#${discrepancy.id}`} className="font-semibold text-navy hover:underline">{discrepancy.title}</a>
                    <ul className="mt-1 space-y-0.5 text-sm text-slate-700">
                      {discrepancy.sources.slice(0, 2).map((source, index) => {
                        const { where, what } = sourceLine(source);
                        return <li key={index} className="wrap-anywhere"><span className="text-slate-600">{where}:</span> {what}</li>;
                      })}
                    </ul>
                    <p className={`mt-1 text-sm font-medium ${line.tone}`}>{line.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          {open.length > shownItems && (
            <p className="text-sm text-slate-700">And {open.length - shownItems} more, each listed in full below.</p>
          )}
        </div>
      )}

      <div className="mt-6 rounded-xl border border-teal-700 p-4">
        <div className="flex gap-3">
          {icon(<><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="m9 14 2 2 4-4" /></>, "text-teal-800")}
          <div className="min-w-0">
            <h3 className="font-bold text-navy">Patient Record Correction Report</h3>
            <p className="mt-1 text-sm text-slate-700">
              Source documents, conflicting entries, dates, questions for your doctors, and requests to correct your records.
            </p>
            <div className="mt-2 flex flex-wrap gap-x-5">
              <Link href="/doctor-visit-prep" className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-800 underline underline-offset-2">
                Build my questions in Doctor Visit Prep
              </Link>
              <Link href="/health-passport" className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-800 underline underline-offset-2">
                Print my Health Passport
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
