// The device copy of the data, in IndexedDB (docs/design/data.md). Every local edit also goes
// into the outbox, so the sync can push it later (docs/design/sync.md).
import { openDB } from './vendor/idb.js';

export const TABLES = ['exercises', 'routines', 'sessions', 'settings', 'drafts'];
export const DB_NAME = 'gym-helper';
const DB_VERSION = 2;   // 2: the drafts table (2026-12-17)
// The one record of the drafts table: the session in progress.
export const DRAFT_ID = 'current';

// A record that only this device has, and that any synced copy replaces: the merge keeps the
// newer updatedAt, and every synced copy is newer than this time.
export const LOCAL_ONLY_TIME = new Date(0).toISOString();

// A newer version of the app in another tab can need a newer DB_VERSION. This tab then closes
// its copy, so the upgrade is not blocked, and reloads into the newer app (the service worker
// already serves it). Every edit is saved at once, so the reload loses no data.
export async function openStore(name = DB_NAME) {
  const db = await openDB(name, DB_VERSION, {
    async upgrade(db, oldVersion, _newVersion, tx) {
      for (const table of TABLES) if (!db.objectStoreNames.contains(table)) db.createObjectStore(table, { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      if (oldVersion === 1) await moveDraftToTable(tx);
    },
    blocking() { db.close(); location.reload(); },
  });
  return db;
}

// Version 1 kept the session in progress in meta, on this device only. It moves to the drafts
// table as a local-only record: it syncs at the next tap, and it never replaces a session that
// another device already sent.
async function moveDraftToTable(tx) {
  const draft = await tx.objectStore('meta').get('draft');
  if (!draft) return;
  await tx.objectStore('drafts').put({ ...draft, id: DRAFT_ID, deleted: false, updatedAt: LOCAL_ONLY_TIME });
  await tx.objectStore('meta').delete('draft');
}

// { exercises: [...], routines: [...], sessions: [...], settings: [...], drafts: [...] }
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

// Store a record that does not sync: no outbox, and the caller chooses its updatedAt.
export const keepLocal = (db, table, record) => db.put(table, record);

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
