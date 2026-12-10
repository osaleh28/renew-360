// Fictional sample records for the demonstration patient "Marcus Robinson".
// These records intentionally disagree so every RENEW feature has something to show.
// The PDF fixtures in fixtures/marcus-story are generated from this same content (scripts/make-story-fixtures.mjs).

export type SampleRecord = {
  id: string;
  fileName: string;
  /** Lines of text with a font size, used to draw the PDF fixture. */
  lines: readonly (readonly [string, number])[];
};

export const sampleRecords: readonly SampleRecord[] = [
  {
    id: "sample-2024-01-intake",
    fileName: "history/2024-01-correctional-intake.pdf",
    lines: [
      ["Correctional Intake Health Assessment", 16],
      ["Patient: Marcus Robinson - Intake screening", 10],
      ["Date of service: January 8, 2024", 10],
      ["", 10],
      ["Past Medical History:", 11],
      ["- Opioid use disorder", 11],
      ["- Hypertension", 11],
      ["- Type 2 diabetes", 11],
      ["Past Surgical History:", 11],
      ["- Appendectomy (2009)", 11],
      ["Current Medications:", 11],
      ["- Buprenorphine-naloxone 8 mg/2 mg once daily", 11],
      ["- Metformin 500 mg twice daily", 11],
      ["Drug Allergies:", 11],
      ["- Penicillin (hives)", 11],
      ["Vital Signs:", 11],
      ["- BP 158/96", 11],
      ["Laboratory Results:", 11],
      ["- Hemoglobin A1c 7.4% (H)", 11],
      ["Immunizations:", 11],
      ["- Tdap (2019)", 11],
      ["- Hepatitis B series complete", 11],
    ],
  },
  {
    id: "sample-2024-03-visit",
    fileName: "history/2024-03-chronic-care-visit.pdf",
    lines: [
      ["Chronic Care Clinic Note", 16],
      ["Patient: Marcus Robinson - Hypertension follow-up", 10],
      ["Date of service: March 14, 2024", 10],
      ["Provider: Dr. Alan Brooks, Facility Medical Unit", 10],
      ["", 10],
      ["Diagnoses:", 11],
      ["- Hypertension", 11],
      ["- Type 2 diabetes", 11],
      ["- Opioid use disorder", 11],
      ["Current Medications:", 11],
      ["- Buprenorphine-naloxone 8 mg/2 mg once daily", 11],
      ["- Lisinopril 10 mg once daily", 11],
      ["- Metformin 500 mg twice daily", 11],
      ["Vital Signs:", 11],
      ["- BP 152/94", 11],
      ["Plan:", 11],
      ["- Start lisinopril 10 mg daily for blood pressure", 11],
      ["- Recheck blood pressure in 3 months", 11],
    ],
  },
  {
    id: "sample-2024-08-visit",
    fileName: "history/2024-08-chronic-care-visit.pdf",
    lines: [
      ["Chronic Care Clinic Note", 16],
      ["Patient: Marcus Robinson - Hypertension follow-up", 10],
      ["Date of service: August 22, 2024", 10],
      ["Provider: Dr. Alan Brooks, Facility Medical Unit", 10],
      ["", 10],
      ["Diagnoses:", 11],
      ["- Hypertension", 11],
      ["- Type 2 diabetes", 11],
      ["- Opioid use disorder", 11],
      ["Current Medications:", 11],
      ["- Buprenorphine-naloxone 8 mg/2 mg once daily", 11],
      ["- Lisinopril 20 mg once daily", 11],
      ["- Metformin 500 mg twice daily", 11],
      ["Vital Signs:", 11],
      ["- BP 146/92", 11],
      ["Plan:", 11],
      ["- Increase lisinopril to 20 mg daily", 11],
    ],
  },
  {
    id: "sample-2025-02-labs",
    fileName: "history/2025-02-laboratory-report.pdf",
    lines: [
      ["Laboratory Report", 16],
      ["Patient: Marcus Robinson", 10],
      ["Collection date: February 5, 2025", 10],
      ["", 10],
      ["Laboratory Results:", 11],
      ["- Hemoglobin A1c 9.2% (H)", 11],
      ["- Creatinine 1.6 mg/dL (H)", 11],
      ["- Potassium 4.4 mmol/L", 11],
    ],
  },
  {
    id: "sample-2025-06-release",
    fileName: "01-facility-release-summary.pdf",
    lines: [
      ["Facility Release Health Summary", 16],
      ["Patient: Marcus Robinson - Release health summary", 10],
      ["Release date: June 12, 2025", 10],
      ["", 10],
      ["Past Medical History:", 11],
      ["- Opioid use disorder", 11],
      ["- Hypertension", 11],
      ["- Type 2 diabetes", 11],
      ["Discharge Medications:", 11],
      ["- Buprenorphine-naloxone 8 mg/2 mg once daily", 11],
      ["- Lisinopril 20 mg once daily", 11],
      ["- Metformin 500 mg twice daily", 11],
      ["Drug Allergies:", 11],
      ["- Penicillin (hives)", 11],
      ["Laboratory Results:", 11],
      ["- Hemoglobin A1c 9.2% (H)", 11],
      ["- Creatinine 1.6 mg/dL (H)", 11],
      ["Follow-up Instructions:", 11],
      ["- Primary care visit within 7 days", 11],
    ],
  },
  {
    id: "sample-2025-06-clinic",
    fileName: "02-community-clinic-intake.pdf",
    lines: [
      ["Community Clinic Intake Note", 16],
      ["Patient: Marcus Robinson - New patient intake", 10],
      ["Visit date: June 20, 2025", 10],
      ["Provider: Dr. Lena Ortiz, Eastside Community Clinic", 10],
      ["", 10],
      ["PMH:", 11],
      ["- HTN", 11],
      ["- T2DM", 11],
      ["Meds:", 11],
      ["- Lisinopril 10 mg once daily", 11],
      ["- Losartan 50 mg once daily", 11],
      ["- Metformin 500 mg twice daily", 11],
      ["Allergies: No Known Allergies", 11],
      ["Follow-up: Primary care visit in 30 days.", 11],
    ],
  },
];

/** The plain text of a sample record, as a PDF reader would return it. */
export function sampleRecordText(record: SampleRecord) {
  return record.lines.map(([text]) => text).join("\n");
}

export function sampleRecordName(record: SampleRecord) {
  return record.fileName.split("/").at(-1) ?? record.fileName;
}
