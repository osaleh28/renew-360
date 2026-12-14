// The patient's own name, date of birth and insurance, saved only in this browser. The name comes from the signed-in account
// (entered at sign-up); the person adds their date of birth and insurance on My Profile. RENEW ships with no built-in patient identity.

/**
 * name is the full name every page shows; firstName and lastName are what My Profile edits.
 * accountId records which account filled the profile, so another account's sign-in replaces it.
 */
export type PatientProfile = {
  name: string; firstName?: string; lastName?: string; dateOfBirth?: string; insurance?: string; accountId?: string;
};

export const maxProfileNameLength = 80;
export const maxInsuranceLength = 200;

export function profileStorageKey(patientId: string) {
  return `renew360:profile:${patientId}`;
}

export function readPatientProfile(snapshot: string | null): PatientProfile {
  if (!snapshot) return { name: "" };
  try {
    const value: unknown = JSON.parse(snapshot);
    if (!value || typeof value !== "object") return { name: "" };
    const { name, firstName, lastName, dateOfBirth, insurance, accountId } = value as Record<string, unknown>;
    const text = (part: unknown) => typeof part === "string" ? part.trim().slice(0, maxProfileNameLength) : "";
    return {
      name: text(name),
      ...(text(firstName) && { firstName: text(firstName) }),
      ...(text(lastName) && { lastName: text(lastName) }),
      ...(typeof dateOfBirth === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) && { dateOfBirth }),
      ...(typeof insurance === "string" && insurance.trim() && { insurance: insurance.trim().slice(0, maxInsuranceLength) }),
      ...(typeof accountId === "string" && { accountId }),
    };
  } catch {
    return { name: "" };
  }
}

/** Whole years between a YYYY-MM-DD birth date and today's YYYY-MM-DD date. */
export function ageFrom(dateOfBirth: string | undefined, today: string) {
  if (!dateOfBirth || !today || dateOfBirth > today) return undefined;
  const [by, bm, bd] = dateOfBirth.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** First and last name for editing; a profile saved with only a full name is split at the first space. */
export function nameParts(profile: PatientProfile) {
  if (profile.firstName || profile.lastName) return { firstName: profile.firstName ?? "", lastName: profile.lastName ?? "" };
  const [firstName = "", ...rest] = profile.name.split(" ");
  return { firstName, lastName: rest.join(" ") };
}

/**
 * The profile to save so it shows the signed-in account's name and birth date, or undefined when nothing changes.
 * A profile filled by this account (or saved before accounts existed) keeps any detail the account lacks.
 */
export function profileForAccount(stored: PatientProfile, account: { id: string; firstName?: string; lastName?: string; dateOfBirth?: string }) {
  const sameAccount = !stored.accountId || stored.accountId === account.id;
  const accountNamed = Boolean(account.firstName || account.lastName);
  const names = accountNamed ? { firstName: account.firstName, lastName: account.lastName }
    : sameAccount ? { firstName: stored.firstName, lastName: stored.lastName } : {};
  const name = accountNamed ? [account.firstName, account.lastName].filter(Boolean).join(" ").slice(0, maxProfileNameLength)
    : sameAccount ? stored.name : "";
  const dateOfBirth = account.dateOfBirth ?? (sameAccount ? stored.dateOfBirth : undefined);
  // Insurance is entered only on My Profile, so it stays with the account that entered it.
  const insurance = sameAccount ? stored.insurance : undefined;
  const next: PatientProfile = {
    name,
    ...(names.firstName && { firstName: names.firstName }),
    ...(names.lastName && { lastName: names.lastName }),
    ...(dateOfBirth && { dateOfBirth }),
    ...(insurance && { insurance }),
    accountId: account.id,
  };
  const same = (Object.keys(next) as (keyof PatientProfile)[]).length === Object.keys(stored).length &&
    (Object.keys(next) as (keyof PatientProfile)[]).every((key) => next[key] === stored[key]);
  return same ? undefined : next;
}
