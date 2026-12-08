import type { MedicalRecord } from "../types/medical-record";

export const demoMedicalRecords: MedicalRecord[] = [
  {
    recordId: "DEMO-REC-001",
    patientId: "DEMO-001",
    documentTitle: "Correctional Facility Discharge Summary",
    documentType: "Discharge Summary",
    documentDate: "2026-11-01",
    sourceOrganization: "Fictional Correctional Healthcare Facility",
    originalDocumentText: `Fictional demonstration record

Medical History:
- Hypertension
- Type 2 Diabetes Mellitus

Medications:
- Lisinopril 10 mg daily
- Metformin 500 mg twice daily

Allergies:
- Penicillin (rash)

Follow-up:
- Primary care within 14 days`,
    dateAdded: "2026-12-02T21:11:56-05:00",
  },
  {
    recordId: "DEMO-REC-002",
    patientId: "DEMO-001",
    documentTitle: "Community Hospital Discharge Summary",
    documentType: "Discharge Summary",
    documentDate: "2026-11-05",
    sourceOrganization: "Fictional Community Hospital",
    originalDocumentText: `Fictional demonstration record

Medical History:
- Hypertension

Medications:
- Lisinopril 20 mg daily

Allergies:
- No Known Allergies

Follow-up:
- Primary care within 7 days`,
    dateAdded: "2026-12-02T21:11:56-05:00",
  },
];
