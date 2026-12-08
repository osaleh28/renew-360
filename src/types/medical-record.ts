import type { Patient } from "./patient";

export type MedicalRecord = {
  /** Unique identifier for the record within the application. */
  recordId: string;
  patientId: Patient["patientId"];
  documentTitle: string;
  /** Examples include discharge summary, medication list, and clinical note. */
  documentType: string;
  /** Document's calendar date in YYYY-MM-DD format. */
  documentDate: string;
  sourceOrganization: string;
  originalDocumentText: string;
  /** ISO 8601 timestamp for when the record was added to the application. */
  dateAdded: string;
};
