import assert from "node:assert/strict";
import test from "node:test";
import {
  createPasswordAccount, googleAccount, readAccounts, readGoogleCredential, readSession, validateSignUp, verifyPassword,
} from "./accounts.ts";

const fields = { email: " Jonah@Example.com ", username: "jonah_e", password: "correct horse", confirmPassword: "correct horse" };

test("sign-up validation checks format, uniqueness, length, and confirmation", async () => {
  assert.deepEqual(validateSignUp(fields, []), {});
  const errors = validateSignUp({ email: "not-an-email", username: "j!", password: "short", confirmPassword: "different" }, []);
  assert.deepEqual(Object.keys(errors).sort(), ["confirmPassword", "email", "password", "username"]);
  const existing = await createPasswordAccount(fields, 1);
  const taken = validateSignUp({ ...fields, username: "JONAH_E" }, [existing]);
  assert.match(taken.email!, /already exists/);
  assert.match(taken.username!, /taken/);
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

test("stored accounts and sessions are validated", async () => {
  const account = await createPasswordAccount(fields, 1);
  const accounts = readAccounts(JSON.stringify([account, { id: "x", email: "x@y.z", username: "x", provider: "password", createdAt: 1 }]));
  assert.deepEqual(accounts, [account]);
  assert.deepEqual(readAccounts("not json"), []);
  assert.deepEqual(readSession(JSON.stringify({ accountId: account.id, signedInAt: 5 }), accounts)?.account, account);
  assert.equal(readSession(JSON.stringify({ accountId: "gone", signedInAt: 5 }), accounts), undefined);
  assert.equal(readSession(null, accounts), undefined);
});

test("Google sign-in reads a verified email and reuses or creates one account", async () => {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = (claims: object) => `${encode({ alg: "RS256" })}.${encode(claims)}.signature`;
  assert.deepEqual(readGoogleCredential(token({ email: "Jonah@Gmail.com", email_verified: true, name: "Jonah Ellis" })),
    { email: "jonah@gmail.com", name: "Jonah Ellis" });
  assert.equal(readGoogleCredential(token({ email: "a@b.c", email_verified: false })), undefined);
  assert.equal(readGoogleCredential("garbage"), undefined);

  const existing = await createPasswordAccount({ ...fields, email: "jonah@gmail.com", username: "jonah" }, 1);
  assert.equal(googleAccount([existing], { email: "jonah@gmail.com" }, 2).account, existing);
  const created = googleAccount([existing], { email: "jonah@outlook.com" }, 2);
  assert.equal(created.account.provider, "google");
  assert.equal(created.account.username, "jonah2");
  assert.equal(created.accounts.length, 2);
});
