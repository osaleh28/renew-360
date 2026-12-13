// Saved health data belongs to one account at a time. Every page reads and writes the live "renew360:" keys; this
// module decides whose data those keys hold. When a different account signs in, the live data is packed away under
// its owner's account and the new account's own data is unpacked in its place. Logging out packs it away too, so
// the next person on this browser starts empty. Packed data uses the "renew-auth:" prefix, which Clear Saved Data
// leaves alone, so it only clears the signed-in account's data.
// Like the accounts themselves this is a browser-only demonstration, not secure separation between people.

export const liveDataPrefix = "renew360:";
export const dataOwnerKey = "renew-auth:data-owner";
const packedPrefix = "renew-auth:data:";
/** Data saved before accounts owned their data: kept, but shown to no one. */
export const unclaimedDataKey = `${packedPrefix}unclaimed`;

export type StorageLike = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;

export function packedDataKey(accountId: string) {
  return packedPrefix + JSON.stringify(accountId);
}

function liveKeys(storage: StorageLike) {
  return Array.from({ length: storage.length }, (_, index) => storage.key(index))
    .filter((key): key is string => key !== null && key.startsWith(liveDataPrefix));
}

function readPacked(raw: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] =>
      entry[0].startsWith(liveDataPrefix) && typeof entry[1] === "string"));
  } catch {
    return {};
  }
}

/** Moves every live key into the packed entry `target`, merging with anything already packed there. */
function pack(storage: StorageLike, target: string) {
  const keys = liveKeys(storage);
  if (!keys.length) return;
  const packed = readPacked(storage.getItem(target));
  for (const key of keys) packed[key] = storage.getItem(key) ?? "";
  storage.setItem(target, JSON.stringify(packed));
  for (const key of keys) storage.removeItem(key);
}

/** Moves an account's packed data back into the live keys. */
function unpack(storage: StorageLike, accountId: string) {
  const key = packedDataKey(accountId);
  for (const [liveKey, value] of Object.entries(readPacked(storage.getItem(key)))) storage.setItem(liveKey, value);
  storage.removeItem(key);
}

/**
 * Makes the live data belong to `accountId`. Returns true when it changed whose data is live, so callers can tell
 * open pages to reload what they show.
 */
export function switchDataTo(storage: StorageLike, accountId: string) {
  const owner = storage.getItem(dataOwnerKey);
  if (owner === accountId) return false;
  pack(storage, owner ? packedDataKey(owner) : unclaimedDataKey);
  unpack(storage, accountId);
  storage.setItem(dataOwnerKey, accountId);
  return true;
}

/** At log out: packs the live data away under its owner, so the browser is empty for whoever comes next. */
export function packAwayData(storage: StorageLike) {
  const owner = storage.getItem(dataOwnerKey);
  pack(storage, owner ? packedDataKey(owner) : unclaimedDataKey);
  storage.removeItem(dataOwnerKey);
}
