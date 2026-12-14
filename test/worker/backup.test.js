import { env, exports } from 'cloudflare:workers';
import { beforeEach, expect, test } from 'vitest';
import { BACKUP_LIMITS, backUp, dumpDatabase } from '../../src/backup.js';
import { NOW_MS, push, routine } from './helpers.js';

// The R2 free tier, and the owner's rule: never reach 10% of it (2026-12-14). A GB is taken as
// 10^9 bytes, the smaller reading.
const FREE_TIER = { storedBytes: 10e9, classA: 1_000_000, classB: 10_000_000 };
const SHARE = 0.1;

// The bucket binding, with each call counted by its R2 price class. A call to any other method
// fails the test: the backup may use only these.
const PRICE_CLASS = { put: 'a', list: 'a', get: 'b', head: 'b', delete: 'free' };
function countedBucket() {
  const calls = { a: 0, b: 0, free: 0 };
  const bucket = Object.fromEntries(Object.entries(PRICE_CLASS).map(([name, priceClass]) => [name, (...args) => {
    calls[priceClass] += 1;
    return env.BACKUPS[name](...args);
  }]));
  return { bucket, calls };
}

const storedKeys = async () => (await env.BACKUPS.list()).objects.map((object) => object.key);
const dayAfter = (start, days) => new Date(Date.parse(start) + days * 24 * 60 * 60 * 1000);

beforeEach(async () => {
  const keys = await storedKeys();
  if (keys.length) await env.BACKUPS.delete(keys);
});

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

test('the limits stay under 10% of the R2 free tier', () => {
  expect(BACKUP_LIMITS.keepDays * BACKUP_LIMITS.maxFileBytes).toBeLessThanOrEqual(BACKUP_LIMITS.maxStoredBytes);
  expect(BACKUP_LIMITS.maxStoredBytes).toBeLessThan(FREE_TIER.storedBytes * SHARE);
});

const DAYS = 200;   // the 90-day cycle, twice

test('200 days of daily runs stay far under 10% of the free operations, and keep 90 copies', { timeout: 30_000 }, async () => {
  await push('budget', { routines: [routine('r1', '2026-12-01T10:00:00Z')] });
  const classAByDay = [];
  for (let day = 0; day < DAYS; day += 1) {
    const { bucket, calls } = countedBucket();
    const now = dayAfter('2027-01-01T06:00:00Z', day);
    await backUp(env.DB, bucket, now);
    await backUp(env.DB, bucket, now);   // a second run on the same day writes nothing
    expect(calls.b).toBe(0);
    expect(calls.a).toBeLessThanOrEqual(3);   // two lists and one put
    classAByDay.push(calls.a);
    expect((await storedKeys()).length).toBeLessThanOrEqual(BACKUP_LIMITS.keepDays);
  }
  // Even with two runs every day, the busiest 31 days stay under 100 Class A operations: 0.01% of
  // the free tier, a thousandth of the 10% rule.
  const busiestMonth = Math.max(...classAByDay.map((_, i) => classAByDay.slice(i, i + 31).reduce((a, b) => a + b, 0)));
  expect(busiestMonth).toBeLessThan(FREE_TIER.classA * SHARE / 1000);
  const keys = await storedKeys();
  expect(keys).toHaveLength(BACKUP_LIMITS.keepDays);
  expect(keys[0]).toBe(`backups/${dayAfter('2027-01-01T06:00:00Z', DAYS - BACKUP_LIMITS.keepDays).toISOString().slice(0, 10)}.sql`);
  expect(keys.at(-1)).toBe(`backups/${dayAfter('2027-01-01T06:00:00Z', DAYS - 1).toISOString().slice(0, 10)}.sql`);
});

test('a copy over the file limit is not written', async () => {
  const limits = { ...BACKUP_LIMITS, maxFileBytes: 100 };
  await expect(backUp(env.DB, env.BACKUPS, new Date(NOW_MS), limits)).rejects.toThrow('over the file limit');
  expect(await storedKeys()).toEqual([]);
});

test('a copy that would fill the bucket past its limit is not written, and other files count', async () => {
  await env.BACKUPS.put('notes/other.txt', 'x'.repeat(5_000));
  const { bytes } = await backUp(env.DB, env.BACKUPS, new Date(NOW_MS), { ...BACKUP_LIMITS, maxStoredBytes: 1_000_000 });
  await env.BACKUPS.delete('backups/2026-12-12.sql');
  const limits = { ...BACKUP_LIMITS, maxStoredBytes: bytes + 4_999 };
  await expect(backUp(env.DB, env.BACKUPS, new Date(NOW_MS), limits)).rejects.toThrow('over the limit');
  expect(await storedKeys()).toEqual(['notes/other.txt']);
});

test('only daily copies older than 90 days are deleted', async () => {
  for (const key of ['backups/2026-09-13.sql', 'backups/2026-09-14.sql', 'backups/notes.txt', 'other/2020-01-01.sql']) await env.BACKUPS.put(key, 'x');
  await backUp(env.DB, env.BACKUPS, new Date('2026-12-12T06:00:00Z'));
  expect(await storedKeys()).toEqual(['backups/2026-09-14.sql', 'backups/2026-12-12.sql', 'backups/notes.txt', 'other/2020-01-01.sql']);
});

test('a failed write to the bucket fails the run, and deletes nothing', async () => {
  await env.BACKUPS.put('backups/2020-01-01.sql', 'x');
  const brokenBucket = { list: () => env.BACKUPS.list(), put: async () => { throw new Error('R2 down'); }, delete: (keys) => env.BACKUPS.delete(keys) };
  await expect(backUp(env.DB, brokenBucket, new Date(NOW_MS))).rejects.toThrow('R2 down');
  expect(await storedKeys()).toEqual(['backups/2020-01-01.sql']);
});
