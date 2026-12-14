import { env, exports } from 'cloudflare:workers';
import { expect, test } from 'vitest';
import { backUp, dumpDatabase } from '../../src/backup.js';
import { NOW_MS, push, routine } from './helpers.js';

// The cron entry point of the deployed Worker at the given time. An error in the run rejects.
const runCron = (iso) => exports.default.scheduled({ scheduledTime: new Date(iso), cron: '0 6 * * *' });

test('the daily copy loads into an empty database and gives back the same database', async () => {
  await push('backup-a', { routines: [routine('r1', '2026-12-01T10:00:00Z', { name: "Rutina d'Ana\nde 2 líneas" })] });
  await push('backup-b', { routines: [routine('r1', '2026-12-02T10:00:00Z')], sessions: [routine('s1', '2026-12-02T11:00:00Z')] });
  const before = await dumpDatabase(env.DB);

  await runCron('2026-12-12T06:00:00Z');
  const copy = await env.BACKUPS.get('backups/2026-12-12.sql');
  const sql = await copy.text();
  expect(sql).toBe(before.sql);

  await env.RESTORE.exec(sql);
  expect((await dumpDatabase(env.RESTORE)).sql).toBe(sql);
  const restored = await env.RESTORE.prepare('SELECT data FROM routines WHERE user_id = ?').bind('backup-a').first();
  expect(JSON.parse(restored.data).name).toBe("Rutina d'Ana\nde 2 líneas");

  // The restored database is another copy, so it has its own epoch (docs/design/sync.md).
  const epochOf = async (db) => (await db.prepare("SELECT value FROM server_meta WHERE key = 'epoch'").first()).value;
  expect(await epochOf(env.RESTORE)).toMatch(/^[0-9a-f]{16}$/);
  expect(await epochOf(env.RESTORE)).not.toBe(await epochOf(env.DB));
});

test('the copy carries its row counts, and a second run on the same day replaces it', async () => {
  await push('backup-c', { exercises: [routine('e1', '2026-12-03T10:00:00Z')] });
  await runCron('2026-12-12T06:00:00Z');
  await push('backup-c', { exercises: [routine('e2', '2026-12-03T10:00:00Z')] });
  await runCron('2026-12-12T06:00:00Z');

  const { objects } = await env.BACKUPS.list({ prefix: 'backups/' });
  expect(objects.map((o) => o.key)).toEqual(['backups/2026-12-12.sql']);
  const copy = await env.BACKUPS.get('backups/2026-12-12.sql');
  const rows = JSON.parse(copy.customMetadata.rows);
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM exercises').first();
  expect(rows.exercises).toBe(n);
  expect(Object.keys(rows)).toEqual(expect.arrayContaining(['exercises', 'routines', 'sessions', 'settings', 'user_revs']));
  expect(Object.keys(rows).some((name) => name.startsWith('_cf_') || name.startsWith('sqlite_'))).toBe(false);
});

test('a failed write to the bucket fails the run', async () => {
  const brokenBucket = { put: async () => { throw new Error('R2 down'); } };
  await expect(backUp(env.DB, brokenBucket, new Date(NOW_MS))).rejects.toThrow('R2 down');
});
