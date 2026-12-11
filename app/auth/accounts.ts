// Demonstration accounts, saved in this browser only. This is NOT secure authentication: anyone with access to
// this browser can read or change localStorage. Passwords are never stored as typed; they are salted and hashed
// with PBKDF2 so the demo does not keep plain-text passwords. Replace with a real server before production use.
// Keys use their own "renew-auth:" prefix so "Clear Saved Data" (which clears "renew360:") keeps accounts.

export type Account = {
  id: string;
  email: string;
  username: string;
  provider: "password" | "google";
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
const iterations = 210_000;

export type SignUpFields = { email: string; username: string; password: string; confirmPassword: string };
export type SignUpErrors = Partial<Record<keyof SignUpFields, string>>;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function validateSignUp(fields: SignUpFields, accounts: readonly Account[]): SignUpErrors {
  const errors: SignUpErrors = {};
  const email = normalizeEmail(fields.email);
  const username = fields.username.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";
  else if (accounts.some((account) => account.email === email)) errors.email = "An account with this email already exists. Log in instead.";
  if (!/^[A-Za-z0-9_.-]{3,30}$/.test(username)) errors.username = "Use 3 to 30 letters, numbers, dots, dashes, or underscores.";
  else if (accounts.some((account) => account.username.toLowerCase() === username.toLowerCase())) errors.username = "That username is taken.";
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

export async function createPasswordAccount(fields: SignUpFields, now: number): Promise<Account> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return {
    id: crypto.randomUUID(), email: normalizeEmail(fields.email), username: fields.username.trim(), provider: "password",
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

/** Reads the email and name from a Google ID token. Demo only: the signature is not verified in the browser. */
export function readGoogleCredential(credential: string): { email: string; name?: string } | undefined {
  try {
    const payload = credential.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(new TextDecoder().decode(fromBase64(payload.padEnd(Math.ceil(payload.length / 4) * 4, "="))));
    if (typeof claims.email !== "string" || claims.email_verified === false) return undefined;
    return { email: normalizeEmail(claims.email), name: typeof claims.name === "string" ? claims.name : undefined };
  } catch {
    return undefined;
  }
}

/** The account for a Google sign-in, creating one the first time. */
export function googleAccount(accounts: readonly Account[], google: { email: string; name?: string }, now: number) {
  const existing = accounts.find(({ email }) => email === google.email);
  if (existing) return { account: existing, accounts: [...accounts] };
  const base = (google.email.split("@")[0].replace(/[^A-Za-z0-9_.-]/g, "") || "member").slice(0, 24);
  let username = base.length >= 3 ? base : `${base}user`;
  for (let suffix = 2; accounts.some((entry) => entry.username.toLowerCase() === username.toLowerCase()); suffix++) username = `${base}${suffix}`;
  const account: Account = { id: crypto.randomUUID(), email: google.email, username, provider: "google", createdAt: now };
  return { account, accounts: [...accounts, account] };
}
