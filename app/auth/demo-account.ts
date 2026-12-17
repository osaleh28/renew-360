// The shared demo login. Accounts live in each browser, so the demo account is created here the first time
// someone uses it in a browser. Like every account in RENEW 360 this is a demonstration, not secure sign-in.
import { createPasswordAccount, normalizeEmail, type Account } from "./accounts.ts";

export const demoEmail = "demo1234@email.com";
export const demoPassword = "demo1234";

/** Jonah's six fictional sample records, served from /public/sample-records. */
export const sampleRecordFiles = [
  "2024-01-correctional-intake.pdf",
  "2024-03-chronic-care-visit.pdf",
  "2024-08-chronic-care-visit.pdf",
  "2025-02-laboratory-report.pdf",
  "01-facility-release-summary.pdf",
  "02-community-clinic-intake.pdf",
] as const;

export function isDemoEmail(email: string) {
  return normalizeEmail(email) === demoEmail;
}

/** The accounts with the demo account added if this browser does not have it yet. `created` says whether it was added. */
export async function withDemoAccount(accounts: readonly Account[], now: number) {
  const existing = accounts.find(({ email }) => email === demoEmail);
  if (existing) return { account: existing, accounts: [...accounts], created: false };
  const account = await createPasswordAccount(
    { firstName: "Jonah", lastName: "Demo", email: demoEmail, password: demoPassword, confirmPassword: demoPassword }, now, accounts);
  return { account, accounts: [...accounts, account], created: true };
}
