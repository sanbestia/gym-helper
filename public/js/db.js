// The device copy of the data, in IndexedDB (docs/design/data.md). Every local edit also goes
// into the outbox, so the sync can push it later (docs/design/sync.md).
import { openDB } from './vendor/idb.js';

export const TABLES = ['exercises', 'routines', 'sessions', 'settings'];
export const DB_NAME = 'gym-helper';
const DB_VERSION = 1;

export function openStore(name = DB_NAME) {
  return openDB(name, DB_VERSION, {
    upgrade(db) {
      for (const table of TABLES) db.createObjectStore(table, { keyPath: 'id' });
      db.createObjectStore('meta');
    },
  });
}

// { exercises: [...], routines: [...], sessions: [...], settings: [...] }
export async function loadAll(db) {
  const lists = await Promise.all(TABLES.map((table) => db.getAll(table)));
  return Object.fromEntries(TABLES.map((table, i) => [table, lists[i]]));
}

// A local edit gets the time of the edit, which decides the merge (docs/design/sync.md).
export const stamp = (records, now = new Date()) => records.map((r) => ({ ...r, updatedAt: now.toISOString() }));

// The records that differ from their stored copy, stamped. A save that changes nothing keeps
// the old time: a new one would let this copy win over a newer edit from another device.
export function stampChanges(records, stored, now = new Date()) {
  const storedById = new Map(stored.map((r) => [r.id, r]));
  return stamp(records.filter((r) => !sameContent(r, storedById.get(r.id))), now);
}

// Equal apart from `updatedAt`, whatever the order of the keys.
const sameContent = (record, stored) => stored !== undefined && content(record) === content(stored);
const content = ({ updatedAt, ...rest }) => JSON.stringify(sortedKeys(rest));
const sortedKeys = (value) => {
  if (Array.isArray(value)) return value.map(sortedKeys);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortedKeys(value[key])]));
};

// Store stamped records and put them in the outbox.
export async function saveLocal(db, table, stamped) {
  const tx = db.transaction([table, 'meta'], 'readwrite');
  const outbox = new Set((await tx.objectStore('meta').get('outbox')) ?? []);
  for (const record of stamped) {
    tx.objectStore(table).put(record);
    outbox.add(`${table}:${record.id}`);
  }
  tx.objectStore('meta').put([...outbox], 'outbox');
  await tx.done;
}

export const getMeta = (db, key) => db.get('meta', key);
export const setMeta = (db, key, value) => db.put('meta', value, key);
export const deleteMeta = (db, key) => db.delete('meta', key);
