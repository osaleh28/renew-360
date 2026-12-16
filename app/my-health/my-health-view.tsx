"use client";

import Link from "next/link";
import type { Patient } from "@/src/types/patient";
import { updateLibraryDocument } from "../records/record-library";
import { cardClass, linkClass, PageHeading, RecordsEmptyState } from "../records/record-ui";
import { TimelineList } from "../records/timeline-list";
import { useRecordAnalysis, useRecordLibrary } from "../records/use-record-library";

export function MyHealthView({ patient }: { patient: Patient }) {
  const analysis = useRecordAnalysis(patient.patientId);
  const { update } = useRecordLibrary(patient.patientId);

  if (!analysis) {
    return (
      <div className="space-y-6">
        <PageHeading title="My Health Timeline" />
        <RecordsEmptyState what="your health timeline" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeading title="My Health Timeline">
        <p>
          Your {analysis.records.length} records in date order, newest first, and what changed between them. If RENEW cannot find a record&rsquo;s date, you can add it.
          Your medications, conditions, allergies, and lab results are in your{" "}
          <Link href="/health-passport" className={linkClass}>Health Passport</Link>.
        </p>
      </PageHeading>

      <section id="timeline" aria-label="My health timeline" className={`${cardClass} scroll-mt-4`}>
        <TimelineList entries={analysis.timeline} onDateChange={(id, date) => update((library) => updateLibraryDocument(library, id, { date: date || undefined }))} />
      </section>
    </div>
  );
}
