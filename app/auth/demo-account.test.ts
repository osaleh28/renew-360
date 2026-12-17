import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { verifyPassword } from "./accounts.ts";
import { demoEmail, demoPassword, isDemoEmail, sampleRecordFiles, withDemoAccount } from "./demo-account.ts";

test("the demo account is created once and signs in with the demo password", async () => {
  const first = await withDemoAccount([], 1);
  assert.equal(first.created, true);
  assert.equal(first.account.email, demoEmail);
  assert.equal(first.account.firstName, "Jonah");
  assert.equal((await verifyPassword(first.accounts, " Demo1234@Email.com ", demoPassword))?.id, first.account.id);
  assert.equal(await verifyPassword(first.accounts, demoEmail, "wrong-password"), undefined);

  const again = await withDemoAccount(first.accounts, 2);
  assert.equal(again.created, false);
  assert.equal(again.accounts.length, 1);
  assert.equal(again.account.id, first.account.id);
});

test("only the demo email counts as the demo login", () => {
  assert.equal(isDemoEmail("DEMO1234@email.com"), true);
  assert.equal(isDemoEmail("someone@email.com"), false);
});

test("every sample record the demo loads is served from public", () => {
  assert.equal(sampleRecordFiles.length, 6);
  for (const name of sampleRecordFiles) assert.ok(existsSync(`public/sample-records/${name}`), name);
});
