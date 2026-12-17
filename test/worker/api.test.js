import { env } from 'cloudflare:workers';
import { describe, expect, test } from 'vitest';
import { handleApi } from '../../src/api.js';
import { call, NOW_MS, ORIGIN, pull, push, routine } from './helpers.js';

const revOf = async (user) =>
  (await env.DB.prepare('SELECT rev FROM user_revs WHERE user_id = ?').bind(user).first())?.rev ?? 0;

describe('login', () => {
  test('a call with no valid token gets 401 and touches no data', async () => {
    expect(await call('/api/me')).toEqual({ status: 401, body: { error: 'not-logged-in' } });
    const forged = await call('/api/changes', {
      method: 'POST', body: { routines: [routine('r1', '2026-12-01T10:00:00Z')] },
      headers: { 'Cf-Access-Jwt-Assertion': 'forged' },
    });
    expect(forged.status).toBe(401);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM routines').first()).toEqual({ n: 0 });
  });

  test('without Access settings every call gets 503', async () => {
    const response = await handleApi(new Request(`${ORIGIN}/api/me`), env.DB, null, NOW_MS);
    expect(response.status).toBe(503);
  });

  test('/api/me gives the user id and email of the token', async () => {
    expect(await call('/api/me', { user: 'me-user' })).toEqual({ status: 200, body: { userId: 'me-user', email: 'me-user@example.com' } });
  });
});

describe('sync', () => {
  test('a push comes back in the pull, with updatedAt in one form', async () => {
    const r = routine('r1', '2026-12-01T07:00:00-03:00');
    expect(await push('sync-a', { routines: [r] })).toEqual({ status: 200, body: { written: 1, rev: 1 } });
    const { body } = await pull('sync-a');
    expect(body.rev).toBe(1);
    expect(body.changes.routines).toEqual([{ ...r, updatedAt: '2026-12-01T10:00:00.000Z' }]);
    expect(body.changes.sessions).toEqual([]);
  });

  test('every pull carries the epoch of the database: the same for each user and each call', async () => {
    const first = (await pull('epoch-a')).body.epoch;
    expect(first).toMatch(/^[0-9a-f]{16}$/);
    expect((await pull('epoch-b')).body.epoch).toBe(first);
    expect((await pull('epoch-a', 5)).body.epoch).toBe(first);
  });

  test('a second push of the same records changes nothing', async () => {
    const changes = { routines: [routine('r1', '2026-12-01T10:00:00Z')], sessions: [routine('s1', '2026-12-01T11:00:00Z')] };
    await push('sync-b', changes);
    const rev = await revOf('sync-b');
    expect((await push('sync-b', changes)).body).toEqual({ written: 0, rev });
    expect((await pull('sync-b', rev)).body.changes.routines).toEqual([]);
  });

  test('the newest updatedAt wins, and an older copy is ignored', async () => {
    await push('sync-c', { routines: [routine('r1', '2026-12-02T10:00:00Z', { name: 'nueva' })] });
    await push('sync-c', { routines: [routine('r1', '2026-12-01T10:00:00Z', { name: 'vieja' })] });
    expect((await pull('sync-c')).body.changes.routines.map((r) => r.name)).toEqual(['nueva']);
    await push('sync-c', { routines: [routine('r1', '2026-12-03T10:00:00Z', { name: 'más nueva' })] });
    expect((await pull('sync-c')).body.changes.routines.map((r) => r.name)).toEqual(['más nueva']);
  });

  test('a pull gives only the records above `since`', async () => {
    await push('sync-d', { routines: [routine('r1', '2026-12-01T10:00:00Z')] });
    const { rev } = (await pull('sync-d')).body;
    await push('sync-d', { sessions: [routine('s1', '2026-12-02T10:00:00Z')] });
    const { body } = await pull('sync-d', rev);
    expect(body.changes.routines).toEqual([]);
    expect(body.changes.sessions.map((s) => s.id)).toEqual(['s1']);
  });

  test('a delete is kept, so the other devices learn about it', async () => {
    await push('sync-e', { sessions: [routine('s1', '2026-12-01T10:00:00Z')] });
    await push('sync-e', { sessions: [routine('s1', '2026-12-02T10:00:00Z', { deleted: true })] });
    expect((await pull('sync-e')).body.changes.sessions).toMatchObject([{ id: 's1', deleted: true }]);
  });
});

describe('isolation between users', () => {
  test('user B cannot read the records of user A', async () => {
    await push('iso-a', { routines: [routine('r1', '2026-12-01T10:00:00Z', { name: 'de A' })] });
    const { body } = await pull('iso-b');
    expect(body).toEqual({ rev: 0, epoch: expect.any(String), changes: { exercises: [], routines: [], sessions: [], settings: [], drafts: [] } });
  });

  test('a record of user B with the same id does not change the record of user A', async () => {
    await push('iso-c', { routines: [routine('r1', '2026-12-01T10:00:00Z', { name: 'de C' })] });
    await push('iso-d', { routines: [routine('r1', '2026-12-09T10:00:00Z', { name: 'de D' })] });
    expect((await pull('iso-c')).body.changes.routines.map((r) => r.name)).toEqual(['de C']);
    expect((await pull('iso-d')).body.changes.routines.map((r) => r.name)).toEqual(['de D']);
  });

  test('a user id in the body or the URL is ignored', async () => {
    await push('iso-e', { routines: [routine('r1', '2026-12-01T10:00:00Z', { userId: 'iso-f', user_id: 'iso-f' })] });
    expect((await pull('iso-f')).body.changes.routines).toEqual([]);
    const viaUrl = await call('/api/changes?since=0&user_id=iso-e', { user: 'iso-f' });
    expect(viaUrl.body.changes.routines).toEqual([]);
  });
});

describe('bad requests', () => {
  const good = () => ({ routines: [routine('r1', '2026-12-01T10:00:00Z')] });

  test.each([
    ['text that is not JSON', '{nope', 400, 'bad-json'],
    ['a list instead of an object', [], 400, 'bad-body'],
    ['an unknown table', { users: [] }, 400, 'bad-table'],
    ['a record with no id', { routines: [{ updatedAt: '2026-12-01T10:00:00Z', deleted: false }] }, 400, 'bad-id'],
    ['an id with a slash', { routines: [routine('a/b', '2026-12-01T10:00:00Z')] }, 400, 'bad-id'],
    ['a missing deleted flag', { routines: [{ id: 'r1', updatedAt: '2026-12-01T10:00:00Z' }] }, 400, 'bad-deleted'],
    ['a date that is not a date', { routines: [routine('r1', 'ayer')] }, 400, 'bad-updated-at'],
    ['an updatedAt more than one day ahead', { routines: [routine('r1', '2026-12-13T15:00:01Z')] }, 400, 'updated-at-in-future'],
    ['the same id twice', { routines: [routine('r1', '2026-12-01T10:00:00Z'), routine('r1', '2026-12-02T10:00:00Z')] }, 400, 'duplicate-id'],
    ['a record over 100 KB', { routines: [routine('r1', '2026-12-01T10:00:00Z', { note: 'x'.repeat(100_001) })] }, 413, 'record-too-large'],
    ['a body over 1 MB', 'x'.repeat(1_000_001), 413, 'too-large'],
  ])('%s gets %i', async (_, body, status, error) => {
    expect(await call('/api/changes', { user: 'bad-a', method: 'POST', body })).toEqual({ status, body: { error } });
    expect(await revOf('bad-a')).toBe(0);
  });

  test('a write from another site gets 403, and a write that is not JSON gets 415', async () => {
    const otherSite = await call('/api/changes', { user: 'bad-b', method: 'POST', body: good(), headers: { Origin: 'https://otro.example' } });
    expect(otherSite).toEqual({ status: 403, body: { error: 'bad-origin' } });
    const form = await call('/api/changes', { user: 'bad-b', method: 'POST', body: JSON.stringify(good()), headers: { 'Content-Type': 'text/plain' } });
    expect(form).toEqual({ status: 415, body: { error: 'not-json' } });
    expect(await revOf('bad-b')).toBe(0);
  });

  test('a bad since, an unknown path and a wrong method get 400, 404 and 405', async () => {
    expect((await call('/api/changes?since=-1', { user: 'bad-c' })).status).toBe(400);
    expect((await call('/api/nada', { user: 'bad-c' })).status).toBe(404);
    expect((await call('/api/me', { user: 'bad-c', method: 'DELETE' })).status).toBe(405);
  });
});
