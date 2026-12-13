import assert from "node:assert/strict";
import test from "node:test";
import { dataOwnerKey, packAwayData, packedDataKey, switchDataTo, unclaimedDataKey } from "./account-data.ts";

function memoryStorage(entries: Record<string, string> = {}) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    get length() { return map.size; },
    key: (index: number) => [...map.keys()][index] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, String(value)),
    removeItem: (key: string) => void map.delete(key),
  };
}

const live = (storage: ReturnType<typeof memoryStorage>) =>
  Object.fromEntries([...storage.map].filter(([key]) => key.startsWith("renew360:")));

test("each account sees only its own saved data, and gets it back after someone else uses the browser", () => {
  const storage = memoryStorage({ "renew-auth:accounts": "[]" });
  assert.equal(switchDataTo(storage, "jonah"), true);
  storage.setItem("renew360:record-library:\"DEMO-001\"", "jonah's records");
  storage.setItem("renew360:profile:DEMO-001", "Jonah");
  assert.equal(switchDataTo(storage, "jonah"), false, "the same account again changes nothing");

  // Maria signs in on the same browser: she starts empty.
  assert.equal(switchDataTo(storage, "maria"), true);
  assert.deepEqual(live(storage), {});
  storage.setItem("renew360:record-library:\"DEMO-001\"", "maria's records");

  // Jonah comes back: his data returns and Maria's is packed away.
  switchDataTo(storage, "jonah");
  assert.deepEqual(live(storage), { "renew360:record-library:\"DEMO-001\"": "jonah's records", "renew360:profile:DEMO-001": "Jonah" });
  assert.equal(storage.getItem(packedDataKey("jonah")), null, "unpacked data is not kept twice");
  switchDataTo(storage, "maria");
  assert.deepEqual(live(storage), { "renew360:record-library:\"DEMO-001\"": "maria's records" });
  assert.equal(storage.getItem("renew-auth:accounts"), "[]", "accounts are never moved");
});

test("logging out leaves the browser empty for the next person, and logging back in restores the data", () => {
  const storage = memoryStorage();
  switchDataTo(storage, "jonah");
  storage.setItem("renew360:conditions:DEMO-001", "[\"Hypertension\"]");
  packAwayData(storage);
  assert.deepEqual(live(storage), {});
  assert.equal(storage.getItem(dataOwnerKey), null);
  switchDataTo(storage, "jonah");
  assert.deepEqual(live(storage), { "renew360:conditions:DEMO-001": "[\"Hypertension\"]" });
});

test("data saved before accounts owned their data is hidden from every account, not deleted", () => {
  const storage = memoryStorage({ "renew360:record-library:\"DEMO-001\"": "old practice uploads" });
  switchDataTo(storage, "jonah");
  assert.deepEqual(live(storage), {});
  assert.match(storage.getItem(unclaimedDataKey) ?? "", /old practice uploads/);
  packAwayData(storage);
  switchDataTo(storage, "maria");
  assert.deepEqual(live(storage), {});
});

test("damaged packed data is ignored", () => {
  const storage = memoryStorage({ [packedDataKey("jonah")]: "not json", [packedDataKey("maria")]: JSON.stringify({ "renew-auth:accounts": "x", "renew360:a": 5 }) });
  switchDataTo(storage, "jonah");
  assert.deepEqual(live(storage), {});
  switchDataTo(storage, "maria");
  assert.deepEqual(live(storage), {}, "only text values under the live prefix are restored");
  assert.equal(storage.getItem("renew-auth:accounts"), null);
});
