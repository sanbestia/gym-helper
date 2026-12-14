import { beforeAll, expect, test } from 'vitest';
import { callApi, pushBodies } from '../../public/js/sync.js';
import { syncText } from '../../public/js/format.js';
import { setLanguage } from '../../public/js/i18n.js';

// The texts below are the Spanish ones.
beforeAll(() => setLanguage('es-AR'));

const entry = (table, id, noteBytes) => ({ table, record: { id, updatedAt: '2026-12-12T18:00:00.000Z', deleted: false, note: 'x'.repeat(noteBytes) } });

test('push bodies stay under the size limit and keep every record once, in order', () => {
  const entries = Array.from({ length: 60 }, (_, i) => entry(i % 3 ? 'sessions' : 'routines', `r${i}`, 50 + (i * 37) % 400));
  const maxBytes = 2_000;
  const bodies = pushBodies(entries, maxBytes);
  expect(bodies.length).toBeGreaterThan(1);
  for (const body of bodies) expect(new TextEncoder().encode(JSON.stringify(body)).length).toBeLessThanOrEqual(maxBytes);
  const sent = bodies.flatMap((body) => Object.values(body).flat().map((r) => r.id));
  expect([...sent].sort()).toEqual(entries.map((e) => e.record.id).sort());
  for (const table of ['routines', 'sessions']) {
    const order = bodies.flatMap((body) => (body[table] ?? []).map((r) => r.id));
    expect(order).toEqual(entries.filter((e) => e.table === table).map((e) => e.record.id));
  }
});

// A fetch that answers only when the call is stopped, like a stalled gym network.
const stalledFetch = (_path, { signal }) => new Promise((_resolve, reject) => {
  signal?.addEventListener('abort', () => reject(signal.reason));
});
const stalledBody = async (_path, { signal }) => ({ ok: true, status: 200, type: 'basic', json: () => stalledFetch(null, { signal }) });

test('an API call with no answer within the time limit ends as offline', async () => {
  for (const fetch of [stalledFetch, stalledBody]) {
    await expect(callApi('/api/me', {}, { fetch, timeoutMs: 20 })).rejects.toMatchObject({ state: 'offline' });
  }
});

test('an API call while the browser knows it is offline ends as offline and sends nothing', async () => {
  const calls = [];
  const fetch = async (path) => { calls.push(path); return { ok: true, status: 200, type: 'basic', json: async () => ({}) }; };
  await expect(callApi('/api/me', {}, { fetch, online: () => false })).rejects.toMatchObject({ state: 'offline' });
  expect(calls).toEqual([]);
});

test('nothing to push gives no body', () => {
  expect(pushBodies([])).toEqual([]);
});

test('the top bar says what waits, before when it last synced', () => {
  const at = new Date(2026, 11, 12, 19, 42);
  expect(syncText({ state: 'ok', at, pending: 0 })).toBe('Sincronizado 19:42');
  expect(syncText({ state: 'ok', at, pending: 3 })).toBe('3 cambios sin subir');
  expect(syncText({ state: 'offline', at, pending: 1 })).toBe('Sin conexión · 1 cambio sin subir');
  expect(syncText({ state: 'expired', at, pending: 0 })).toBe('Tu sesión venció');
});
