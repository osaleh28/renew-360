// Demonstration accounts, saved in this browser only. This is NOT secure authentication: anyone with access to
// this browser can read or change localStorage. Passwords are never stored as typed; they are salted and hashed
// with PBKDF2 so the demo does not keep plain-text passwords. Replace with a real server before production use.
// Keys use their own "renew-auth:" prefix so "Clear Saved Data" (which clears "renew360:") keeps accounts.

export type Account = {
  id: string;
  email: string;
  username: string;
  provider: "password" | "google";
  /** The person's name, from sign-up or Google, used for the greeting and My Profile. */
  firstName?: string;
  lastName?: string;
  /** YYYY-MM-DD, added by the person on My Profile. */
  dateOfBirth?: string;
  /** Base64 PBKDF2-SHA256 hash and salt, for password accounts only. */
  passwordHash?: string;
  salt?: string;
  createdAt: number;
};

export type Session = { accountId: string; signedInAt: number };

export const accountsStorageKey = "renew-auth:accounts";
export const sessionStorageKey = "renew-auth:session";
export const authChangedEvent = "renew-auth-changed";
export const minPasswordLength = 8;
export const maxNameLength = 80;
const iterations = 210_000;

export type SignUpFields = { firstName: string; lastName: string; email: string; password: string; confirmPassword: string };
export type SignUpErrors = Partial<Record<keyof SignUpFields, string>>;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/** Today's date in this computer's time zone, as YYYY-MM-DD. */
export function localToday(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** True for a real calendar date written YYYY-MM-DD. */
export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** The first and last name, joined, or "" when neither is known. */
export function fullName(person: { firstName?: string; lastName?: string }) {
  return [person.firstName, person.lastName].filter(Boolean).join(" ");
}

/** A name as saved: trimmed, inner spaces collapsed, and cut to the maximum length. */
export function cleanName(name: string) {
  return name.trim().replace(/\s+/g, " ").slice(0, maxNameLength);
}

export function validateSignUp(fields: SignUpFields, accounts: readonly Account[]): SignUpErrors {
  const errors: SignUpErrors = {};
  if (!fields.firstName.trim()) errors.firstName = "Enter your first name.";
  if (!fields.lastName.trim()) errors.lastName = "Enter your last name.";
  const email = normalizeEmail(fields.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";
  else if (accounts.some((account) => account.email === email)) errors.email = "An account with this email already exists. Log in instead.";
  if (fields.password.length < minPasswordLength) errors.password = `Use at least ${minPasswordLength} characters.`;
  if (fields.confirmPassword !== fields.password) errors.confirmPassword = "Passwords do not match.";
  return errors;
}

function isAccount(value: unknown): value is Account {
  if (!value || typeof value !== "object") return false;
  const account = value as Record<string, unknown>;
  return typeof account.id === "string" && typeof account.email === "string" && typeof account.username === "string" &&
    (account.provider === "password" || account.provider === "google") && typeof account.createdAt === "number" &&
    (account.provider === "google" || (typeof account.passwordHash === "string" && typeof account.salt === "string"));
}

export function readAccounts(raw: string | null): Account[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter(isAccount) : [];
  } catch {
    return [];
  }
}

export function readSession(raw: string | null, accounts: readonly Account[]): { session: Session; account: Account } | undefined {
  if (!raw) return undefined;
  try {
    const session = JSON.parse(raw) as Session;
    const account = accounts.find(({ id }) => id === session?.accountId);
    return account && typeof session.signedInAt === "number" ? { session, account } : undefined;
  } catch {
    return undefined;
  }
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (character) => character.charCodeAt(0));

export async function hashPassword(password: string, salt: Uint8Array) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256);
  return toBase64(new Uint8Array(bits));
}

/** A username nobody in this browser has, made from the email address. People never type it. */
export function uniqueUsername(email: string, accounts: readonly Account[]) {
  const base = (email.split("@")[0].replace(/[^A-Za-z0-9_.-]/g, "") || "member").slice(0, 24);
  let username = base.length >= 3 ? base : `${base}user`;
  for (let suffix = 2; accounts.some((entry) => entry.username.toLowerCase() === username.toLowerCase()); suffix++) username = `${base}${suffix}`;
  return username;
}

export async function createPasswordAccount(fields: SignUpFields, now: number, accounts: readonly Account[] = []): Promise<Account> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const email = normalizeEmail(fields.email);
  return {
    id: crypto.randomUUID(), email, username: uniqueUsername(email, accounts), provider: "password",
    firstName: cleanName(fields.firstName), lastName: cleanName(fields.lastName),
    passwordHash: await hashPassword(fields.password, salt), salt: toBase64(salt), createdAt: now,
  };
}

/** The matching account, or undefined. Callers should show one message for every failure. */
export async function verifyPassword(accounts: readonly Account[], email: string, password: string) {
  const account = accounts.find((entry) => entry.email === normalizeEmail(email) && entry.provider === "password");
  if (!account?.salt || !account.passwordHash) return undefined;
  const hash = await hashPassword(password, fromBase64(account.salt));
  // Compare every character so timing does not reveal how much of the hash matched.
  let difference = hash.length ^ account.passwordHash.length;
  for (let index = 0; index < hash.length; index++) difference |= hash.charCodeAt(index) ^ (account.passwordHash.charCodeAt(index) || 0);
  return difference === 0 ? account : undefined;
}

type GoogleProfile = { email: string; firstName?: string; lastName?: string };

/** Reads the email and name from a Google ID token. Demo only: the signature is not verified in the browser. */
export function readGoogleCredential(credential: string): GoogleProfile | undefined {
  try {
    const payload = credential.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(new TextDecoder().decode(fromBase64(payload.padEnd(Math.ceil(payload.length / 4) * 4, "="))));
    if (typeof claims.email !== "string" || claims.email_verified === false) return undefined;
    const text = (value: unknown) => typeof value === "string" && value.trim() ? cleanName(value) : undefined;
    let firstName = text(claims.given_name);
    let lastName = text(claims.family_name);
    if (!firstName && !lastName && text(claims.name)) {
      const [first, ...rest] = text(claims.name)!.split(" ");
      firstName = first;
      lastName = rest.join(" ") || undefined;
    }
    return { email: normalizeEmail(claims.email), ...(firstName && { firstName }), ...(lastName && { lastName }) };
  } catch {
    return undefined;
  }
}

/** The account for a Google sign-in, creating one the first time. */
export function googleAccount(accounts: readonly Account[], google: GoogleProfile, now: number) {
  const { firstName, lastName } = google;
  const existing = accounts.find(({ email }) => email === google.email);
  if (existing && (fullName(existing) || !(firstName || lastName))) return { account: existing, accounts: [...accounts] };
  if (existing) {
    const named = { ...existing, ...(firstName && { firstName }), ...(lastName && { lastName }) };
    return { account: named, accounts: accounts.map((entry) => entry === existing ? named : entry) };
  }
  const account: Account = {
    id: crypto.randomUUID(), email: google.email, username: uniqueUsername(google.email, accounts), provider: "google",
    ...(firstName && { firstName }), ...(lastName && { lastName }), createdAt: now,
  };
  return { account, accounts: [...accounts, account] };
}

/** What the header calls the person: their first name, or their username when no name is saved. */
export function greetingName(account: Account) {
  return account.firstName || account.lastName || account.username;
}

/** The accounts with one account's name and birth date replaced, as saved from My Profile. */
export function withAccountProfile(accounts: readonly Account[], accountId: string,
  profile: { firstName?: string; lastName?: string; dateOfBirth?: string }) {
  return accounts.map((account) => {
    if (account.id !== accountId) return account;
    const updated: Account = { ...account };
    delete updated.firstName;
    delete updated.lastName;
    delete updated.dateOfBirth;
    const firstName = cleanName(profile.firstName ?? "");
    const lastName = cleanName(profile.lastName ?? "");
    return { ...updated, ...(firstName && { firstName }), ...(lastName && { lastName }), ...(profile.dateOfBirth && { dateOfBirth: profile.dateOfBirth }) };
  });
}
