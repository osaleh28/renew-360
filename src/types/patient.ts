export type Patient = {
  patientId: string;
  /** The patient's own name and age come from their saved profile, never from built-in data. */
  name?: string;
  age?: number;
  medicalConditions?: string[];
  medications?: string[];
  allergies?: string[];
  medicalRecords?: string[];
  insuranceInformation?: string;
  followUpTasks?: string[];
};
