export type Patient = {
  patientId: string;
  name: string;
  age: number;
  medicalConditions?: string[];
  medications?: string[];
  allergies?: string[];
  medicalRecords?: string[];
  insuranceInformation?: string;
  followUpTasks?: string[];
};
