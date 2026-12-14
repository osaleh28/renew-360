import assert from "node:assert/strict";
import test from "node:test";
import {
  createPasswordAccount, googleAccount, greetingName, isCalendarDate, localToday, readAccounts, readGoogleCredential, readSession,
  uniqueUsername, validateSignUp, verifyPassword, withAccountProfile,
} from "./accounts.ts";
import { nameParts, profileForAccount } from "../components/profile-storage.ts";

const fields = { firstName: " Jonah ", lastName: " Ellis ", email: " Jonah@Example.com ", password: "correct horse", confirmPassword: "correct horse" };

test("sign-up validation checks names, email format and uniqueness, length, and confirmation", async () => {
  assert.deepEqual(validateSignUp(fields, []), {});
  const errors = validateSignUp({ firstName: "  ", lastName: "", email: "not-an-email", password: "short", confirmPassword: "different" }, []);
  assert.deepEqual(Object.keys(errors).sort(), ["confirmPassword", "email", "firstName", "lastName", "password"]);
  const existing = await createPasswordAccount(fields, 1);
  assert.match(validateSignUp(fields, [existing]).email!, /already exists/);
});

test("birth dates are checked as real calendar dates", () => {
  assert.ok(isCalendarDate("2024-02-29") && !isCalendarDate("2023-02-29") && !isCalendarDate("03/04/1985"));
  assert.equal(localToday(new Date(2026, 11, 3)), "2026-12-03");
});

test("passwords are stored only as salted hashes and verified by email", async () => {
  const account = await createPasswordAccount(fields, 1);
  assert.equal(account.email, "jonah@example.com");
  assert.ok(!JSON.stringify(account).includes("correct horse"));
  const again = await createPasswordAccount(fields, 1);
  assert.notEqual(again.passwordHash, account.passwordHash, "each account gets its own salt");
  assert.equal(await verifyPassword([account], "JONAH@example.com", "correct horse"), account);
  assert.equal(await verifyPassword([account], "jonah@example.com", "wrong password"), undefined);
  assert.equal(await verifyPassword([account], "someone@example.com", "correct horse"), undefined);
});

test("sign-up saves the first and last name, makes its own username, and greets by first name", async () => {
  const account = await createPasswordAccount(fields, 1);
  assert.equal(account.firstName, "Jonah");
  assert.equal(account.lastName, "Ellis");
  assert.equal(account.dateOfBirth, undefined, "sign-up does not ask for a birth date");
  assert.equal(account.username, "jonah");
  assert.equal(greetingName(account), "Jonah");
  assert.equal(uniqueUsername("jonah@other.org", [account]), "jonah2");
  assert.equal(greetingName({ ...account, firstName: undefined, lastName: undefined }), "jonah", "an account without a name falls back to its username");
});

test("stored accounts and sessions are validated", async () => {
  const account = await createPasswordAccount(fields, 1);
  const accounts = readAccounts(JSON.stringify([account, { id: "x", email: "x@y.z", username: "x", provider: "password", createdAt: 1 }]));
  assert.deepEqual(accounts, [account]);
  assert.deepEqual(readAccounts("not json"), []);
  assert.deepEqual(readSession(JSON.stringify({ accountId: account.id, signedInAt: 5 }), accounts)?.account, account);
  assert.equal(readSession(JSON.stringify({ accountId: "gone", signedInAt: 5 }), accounts), undefined);
  assert.equal(readSession(null, accounts), undefined);
});

test("Google sign-in reads a verified email and name, and reuses or creates one account", async () => {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = (claims: object) => `${encode({ alg: "RS256" })}.${encode(claims)}.signature`;
  assert.deepEqual(readGoogleCredential(token({ email: "Jonah@Gmail.com", email_verified: true, given_name: "Jonah", family_name: "Ellis" })),
    { email: "jonah@gmail.com", firstName: "Jonah", lastName: "Ellis" });
  assert.deepEqual(readGoogleCredential(token({ email: "a@b.c", name: "Mary Ann Smith" })), { email: "a@b.c", firstName: "Mary", lastName: "Ann Smith" });
  assert.equal(readGoogleCredential(token({ email: "a@b.c", email_verified: false })), undefined);
  assert.equal(readGoogleCredential("garbage"), undefined);

  const existing = await createPasswordAccount({ ...fields, email: "jonah@gmail.com" }, 1);
  assert.equal(googleAccount([existing], { email: "jonah@gmail.com", firstName: "Someone" }, 2).account, existing);
  const created = googleAccount([existing], { email: "jonah@outlook.com", firstName: "Maria", lastName: "Lopez" }, 2);
  assert.equal(created.account.provider, "google");
  assert.equal(created.account.username, "jonah2");
  assert.equal(created.account.firstName, "Maria");
  assert.equal(created.accounts.length, 2);

  const unnamed = googleAccount([], { email: "sam@gmail.com" }, 1).account;
  const named = googleAccount([unnamed], { email: "sam@gmail.com", firstName: "Sam", lastName: "Reyes" }, 2);
  assert.equal(greetingName(named.account), "Sam");
  assert.equal(named.accounts.length, 1);
});

test("the account's name fills My Profile, and profile edits, birth date included, go back to the account", async () => {
  const account = await createPasswordAccount(fields, 1);

  // A new, empty profile is filled in; a filled one is left alone.
  const filled = profileForAccount({ name: "" }, account);
  assert.deepEqual(filled, { name: "Jonah Ellis", firstName: "Jonah", lastName: "Ellis", accountId: account.id });
  assert.equal(profileForAccount(filled!, account), undefined);

  // The person adds a birth date on My Profile; it is saved to the account and kept.
  const [withBirthDate] = withAccountProfile([account], account.id, { firstName: "Jonah", lastName: "R. Ellis", dateOfBirth: "1985-03-04" });
  assert.deepEqual([withBirthDate.firstName, withBirthDate.lastName, withBirthDate.dateOfBirth], ["Jonah", "R. Ellis", "1985-03-04"]);
  assert.equal(withBirthDate.passwordHash, account.passwordHash);
  assert.equal(readAccounts(JSON.stringify([withBirthDate])).length, 1);
  assert.deepEqual(profileForAccount(filled!, withBirthDate),
    { name: "Jonah R. Ellis", firstName: "Jonah", lastName: "R. Ellis", dateOfBirth: "1985-03-04", accountId: account.id });
  const [cleared] = withAccountProfile([withBirthDate], account.id, { firstName: "Jonah", lastName: "Ellis" });
  assert.equal(cleared.dateOfBirth, undefined, "a cleared birth date is removed");

  // Insurance is entered only on My Profile: signing in again keeps it, and another account never sees it.
  const insured = { ...filled!, insurance: "Fictional Medicaid, member ID 000111" };
  assert.equal(profileForAccount(insured, account), undefined, "signing in again leaves the insurance alone");
  assert.equal(profileForAccount(insured, withBirthDate)?.insurance, "Fictional Medicaid, member ID 000111");

  // Another account signing in on this browser replaces the details instead of mixing them.
  const google = googleAccount([account], { email: "maria@gmail.com", firstName: "Maria", lastName: "Lopez" }, 2).account;
  assert.deepEqual(profileForAccount({ ...filled!, dateOfBirth: "1985-03-04", insurance: "Fictional Medicaid" }, google),
    { name: "Maria Lopez", firstName: "Maria", lastName: "Lopez", accountId: google.id });

  // A profile saved before accounts had details keeps what the account does not know.
  assert.deepEqual(profileForAccount({ name: "Jonah E.", dateOfBirth: "1985-03-04" }, { id: "old" }),
    { name: "Jonah E.", dateOfBirth: "1985-03-04", accountId: "old" });
  assert.deepEqual(nameParts({ name: "Mary Ann Smith" }), { firstName: "Mary", lastName: "Ann Smith" });
  assert.deepEqual(nameParts(filled!), { firstName: "Jonah", lastName: "Ellis" });
});
