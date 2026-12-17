// The device side of the sync (docs/design/sync.md): push the outbox, then pull what is new.
// The newest updatedAt wins, with the same merge rule as the server.
import { TABLES, getMeta, setMeta } from './db.js';
import { errorEntry, queueError, sendQueuedErrors } from './error-report.js';
import { winners } from './shared/merge.js';

export const CHANGE_DELAY_MS = 5_000;
export const PERIOD_MS = 5 * 60_000;
// While a session can change on another device (owner's decision, 2026-12-17). A sync with no
// changes is two small requests and reads only an index, far below the free limits.
export const SOONER_PERIOD_MS = 20_000;
export const MAX_PUSH_BYTES = 500_000;   // the server takes 1 MB; half leaves room
// A gym network can stall a request for minutes. Long enough for a first full pull on a slow line.
export const CALL_TIMEOUT_MS = 30_000;
const LOCK_NAME = 'gym-helper-sync';

// A failed sync carries one of these states: offline, expired, not-configured, other-account, error.
export class SyncError extends Error {
  constructor(state, detail = state) {
    super(detail);
    this.state = state;
  }
}

// One API call. Access answers an expired login with a redirect to its login page, not JSON.
// A call that gets no answer within the time limit counts as offline, so the sync ends.
// When the browser already knows it is offline, no request goes out: it could only fail.
const browserOnline = () => globalThis.navigator?.onLine !== false;

export async function callApi(path, init = {}, { fetch = globalThis.fetch, timeoutMs = CALL_TIMEOUT_MS, online = browserOnline } = {}) {
  if (!online()) throw new SyncError('offline');
  const signal = AbortSignal.timeout(timeoutMs);
  let response;
  try {
    response = await fetch(path, { ...init, redirect: 'manual', credentials: 'same-origin', cache: 'no-store', signal });
  } catch {
    throw new SyncError('offline');
  }
  if (response.type === 'opaqueredirect' || response.status === 401) throw new SyncError('expired');
  if (response.status === 503) throw new SyncError('not-configured');
  if (!response.ok) throw new SyncError('error', `HTTP ${response.status}`);
  try {
    return await response.json();
  } catch (error) {
    if (signal.aborted) throw new SyncError('offline');
    throw error;
  }
}

// Split records into push bodies of at most `maxBytes` of JSON each.
const TABLE_BYTES = 32;   // more than the JSON of `"sessions":[],`
const byteLength = (text) => new TextEncoder().encode(text).length;

export function pushBodies(entries, maxBytes = MAX_PUSH_BYTES) {
  const bodies = [];
  let body = {}, bytes = 2;
  for (const { table, record } of entries) {
    const recordBytes = byteLength(JSON.stringify(record)) + 1;
    if (bytes > 2 && bytes + recordBytes + TABLE_BYTES > maxBytes) {
      bodies.push(body);
      [body, bytes] = [{}, 2];
    }
    if (!body[table]) { body[table] = []; bytes += TABLE_BYTES; }
    body[table].push(record);
    bytes += recordBytes;
  }
  if (bytes > 2) bodies.push(body);
  return bodies;
}

// One full sync. Returns { pulled }: how many records the pull wrote on this device.
export async function syncOnce(db, api = callApi) {
  await checkAccount(db, api);
  await pushOutbox(db, api);
  let pulled = await pull(db, api);
  if (pulled === SERVER_WENT_BACK) {
    // The server is an older copy, restored from a backup (docs/design/sync.md). It may lack
    // records that this device sent before, so send them all again: the server keeps the newer
    // copy of each. Then take every record of the server.
    await queueEverything(db);
    await pushOutbox(db, api);
    pulled = await pull(db, api);
  }
  return { pulled };
}

const SERVER_WENT_BACK = Symbol('server went back');

// Put every record of this device in the outbox, and forget the server's rev and epoch.
async function queueEverything(db) {
  const keys = [];
  for (const table of TABLES) for (const id of await db.getAllKeys(table)) keys.push(`${table}:${id}`);
  const tx = db.transaction('meta', 'readwrite');
  tx.store.put(keys, 'outbox');
  tx.store.put(0, 'rev');
  tx.store.delete('epoch');
  await tx.done;
}

// The device data belongs to one account. If another person logs in on this device, stop:
// their sync must never upload the first person's data.
async function checkAccount(db, api) {
  const me = await api('/api/me');
  const owner = await getMeta(db, 'owner');
  if (owner && owner.userId !== me.userId) throw new SyncError('other-account');
  if (!owner || owner.email !== me.email) await setMeta(db, 'owner', me);
}

async function pushOutbox(db, api) {
  const keys = (await getMeta(db, 'outbox')) ?? [];
  if (!keys.length) return;
  const entries = [];
  for (const key of keys) {
    const [table, id] = key.split(':');
    const record = await db.get(table, id);
    if (record) entries.push({ table, record });
  }
  for (const body of pushBodies(entries)) {
    await api('/api/changes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    await removeSent(db, body);
  }
  await removeMissing(db, keys, entries);
}

// A record that changed again during the push stays in the outbox for the next sync.
async function removeSent(db, body) {
  const tx = db.transaction([...TABLES, 'meta'], 'readwrite');
  const outbox = new Set((await tx.objectStore('meta').get('outbox')) ?? []);
  for (const [table, records] of Object.entries(body)) {
    for (const sent of records) {
      const now = await tx.objectStore(table).get(sent.id);
      if (now?.updatedAt === sent.updatedAt) outbox.delete(`${table}:${sent.id}`);
    }
  }
  tx.objectStore('meta').put([...outbox], 'outbox');
  await tx.done;
}

async function removeMissing(db, keys, entries) {
  const found = new Set(entries.map(({ table, record }) => `${table}:${record.id}`));
  const missing = keys.filter((key) => !found.has(key));
  if (!missing.length) return;
  const outbox = new Set((await getMeta(db, 'outbox')) ?? []);
  missing.forEach((key) => outbox.delete(key));
  await setMeta(db, 'outbox', [...outbox]);
}

// A new epoch means another copy of the database; a lower rev, the same copy put back in time
// (D1 Time Travel). Either way the server went back, and this pull writes nothing.
async function pull(db, api) {
  const since = (await getMeta(db, 'rev')) ?? 0;
  const { rev, epoch, changes } = await api(`/api/changes?since=${since}`);
  const knownEpoch = await getMeta(db, 'epoch');
  if ((knownEpoch !== undefined && knownEpoch !== epoch) || rev < since) return SERVER_WENT_BACK;
  const tx = db.transaction([...TABLES, 'meta'], 'readwrite');
  let written = 0;
  for (const table of TABLES) {
    const incoming = changes[table] ?? [];
    const stored = new Map();
    for (const record of incoming) stored.set(record.id, await tx.objectStore(table).get(record.id));
    for (const record of winners(stored, incoming)) {
      tx.objectStore(table).put(record);
      written += 1;
    }
  }
  tx.objectStore('meta').put(rev, 'rev');
  tx.objectStore('meta').put(epoch, 'epoch');
  await tx.done;
  return written;
}

// When to sync: app open, back on screen, signal back, after a change, every 5 minutes on
// screen (every 20 seconds while `soonerWhile()` is true), and on demand. `onStatus` gets
// { state, at, pending }; `onPulled` runs after a pull wrote.
export class Syncer {
  constructor(db, { onStatus, onPulled, soonerWhile = () => false, api = callApi }) {
    Object.assign(this, { db, onStatus, onPulled, soonerWhile, api });
    this.status = { state: 'idle', at: null, pending: 0 };
    this.changeTimer = null;
  }

  start() {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.now(); });
    window.addEventListener('online', () => this.now());
    setInterval(() => { if (document.visibilityState === 'visible') this.now(); }, PERIOD_MS);
    setInterval(() => { if (document.visibilityState === 'visible' && this.soonerWhile()) this.now(); }, SOONER_PERIOD_MS);
    return this.now();
  }

  // After a local change: show the waiting count now, and sync when the changes stop.
  soon() {
    clearTimeout(this.changeTimer);
    this.changeTimer = setTimeout(() => this.now(), CHANGE_DELAY_MS);
    return this.refreshPending();
  }

  async now() {
    clearTimeout(this.changeTimer);
    const run = () => this.runOnce();
    return navigator.locks ? navigator.locks.request(LOCK_NAME, run) : run();
  }

  async runOnce() {
    this.report({ state: 'syncing' });
    try {
      const { pulled } = await syncOnce(this.db, this.api);
      this.report({ state: 'ok', at: new Date() });
      if (pulled) await this.onPulled();
      // A report that fails to go stays queued; it must not turn a good sync into a failed one.
      await sendQueuedErrors(this.db, this.api).catch(() => {});
    } catch (error) {
      this.report({ state: error instanceof SyncError ? error.state : 'error', detail: error.message });
      // A SyncError is a known state (offline, an HTTP status that the Worker logs itself).
      if (!(error instanceof SyncError)) await queueError(this.db, errorEntry(error, 'sync'));
    }
    return this.refreshPending();
  }

  async refreshPending() {
    this.report({ pending: ((await getMeta(this.db, 'outbox')) ?? []).length });
  }

  report(change) {
    this.status = { ...this.status, ...change };
    this.onStatus(this.status);
  }
}
