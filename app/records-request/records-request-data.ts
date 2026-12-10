export const recordTypes = {
  "release-summary": "Discharge or release summary",
  medications: "Medication list and medication administration records",
  problems: "Problem list and diagnoses",
  allergies: "Allergy list",
  labs: "Laboratory results",
  immunizations: "Immunization records",
  notes: "Clinic and progress notes",
  "behavioral-health": "Mental health and substance use treatment records",
  imaging: "Imaging reports",
} as const;

export type RecordType = keyof typeof recordTypes;

export const deliveryMethods = {
  mail: "Mail paper copies to me",
  email: "Email electronic copies to me",
  pickup: "I will pick them up",
  provider: "Send them directly to my new provider",
} as const;

export type DeliveryMethod = keyof typeof deliveryMethods;

export const requestStatuses = {
  drafted: "Drafted",
  sent: "Sent",
  "follow-up": "Needs follow-up",
  received: "Records received",
} as const;

export type RequestStatus = keyof typeof requestStatuses;

export type RecordsRequest = {
  id: string;
  facility: string;
  facilityAddress?: string;
  recordTypes: RecordType[];
  dateFrom?: string;
  dateTo?: string;
  delivery: DeliveryMethod;
  deliveryDetail?: string;
  purpose?: string;
  status: RequestStatus;
  createdAt: number;
  sentOn?: string;
  note?: string;
};

export const maxRequestText = 300;

export function recordsRequestStorageKey(patientId: string) {
  return "renew360:records-requests:" + JSON.stringify(patientId);
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.slice(0, maxRequestText) : undefined;
}

function date(value: unknown) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

export function readRecordsRequests(raw: string | null, patientId: string): RecordsRequest[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw);
    if (value?.version !== 1 || value.patientId !== patientId || !Array.isArray(value.requests)) return [];
    return value.requests.flatMap((request: Record<string, unknown>) => {
      if (!request || typeof request.id !== "string" || !text(request.facility) || typeof request.createdAt !== "number" ||
        !Object.hasOwn(deliveryMethods, request.delivery as string) || !Object.hasOwn(requestStatuses, request.status as string)) return [];
      return [{
        id: request.id, facility: text(request.facility)!, facilityAddress: text(request.facilityAddress),
        recordTypes: Array.isArray(request.recordTypes) ? request.recordTypes.filter((type): type is RecordType => Object.hasOwn(recordTypes, type)) : [],
        dateFrom: date(request.dateFrom), dateTo: date(request.dateTo), delivery: request.delivery as DeliveryMethod,
        deliveryDetail: text(request.deliveryDetail), purpose: text(request.purpose), status: request.status as RequestStatus,
        createdAt: request.createdAt, sentOn: date(request.sentOn), note: text(request.note),
      } satisfies RecordsRequest];
    });
  } catch {
    return [];
  }
}

const longDate = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
const formatDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? longDate.format(new Date(value + "T00:00:00Z")) : "[Date]";

/** A records request letter based on the HIPAA right of access (45 CFR 164.524). */
export function buildRequestLetter(request: Omit<RecordsRequest, "id" | "status" | "createdAt">, patient: { name: string; dateOfBirth?: string; contact?: string }, today: string) {
  const types = request.recordTypes.length ? request.recordTypes.map((type) => recordTypes[type]) : ["My complete medical record"];
  const range = request.dateFrom && request.dateTo ? `from ${formatDate(request.dateFrom)} to ${formatDate(request.dateTo)}`
    : request.dateFrom ? `from ${formatDate(request.dateFrom)} to the present` : request.dateTo ? `through ${formatDate(request.dateTo)}` : "for all dates of service";
  const delivery = {
    mail: `Please mail paper copies to: ${request.deliveryDetail ?? "[my mailing address]"}.`,
    email: `Please send electronic copies to: ${request.deliveryDetail ?? "[my email address]"}.`,
    pickup: "I will pick up the records. Please contact me when they are ready.",
    provider: `Please send the records directly to: ${request.deliveryDetail ?? "[my new provider's name and address]"}.`,
  }[request.delivery];
  const lines = [
    formatDate(today),
    "",
    "Medical Records / Health Information Management",
    request.facility,
    ...(request.facilityAddress ? [request.facilityAddress] : []),
    "",
    "Re: Request for access to my health records",
    "",
    "To whom it may concern:",
    "",
    "Under the HIPAA Privacy Rule right of access (45 CFR 164.524), I am requesting copies of my health records.",
    "",
    `Name: ${patient.name}`,
    ...(patient.dateOfBirth ? [`Date of birth: ${formatDate(patient.dateOfBirth)}`] : []),
    ...(patient.contact ? [`Phone or email: ${patient.contact}`] : []),
    "",
    `Records requested, ${range}:`,
    ...types.map((type) => `  • ${type}`),
    "",
    delivery,
    ...(request.purpose ? ["", `Reason for request: ${request.purpose}`] : []),
    "",
    "I understand you may charge a reasonable, cost-based fee. Please let me know the cost before processing if there is a fee. " +
      "Under HIPAA, you must respond within 30 days of receiving this request.",
    ...(request.recordTypes.includes("behavioral-health")
      ? ["", "If substance use treatment records require a separate signed consent under 42 CFR Part 2, please send me the form."] : []),
    "",
    "Thank you,",
    "",
    "",
    "______________________________",
    patient.name,
  ];
  return lines.join("\n");
}
