// The backup's R2 budget, from the config and the code (docs/design/backup.md). Owner's rule
// (2026-12-14): never reach 10% of the free tier. test/worker/backup.test.js counts the
// operations of real runs; these checks cover what a run cannot show.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

// wrangler.jsonc, without its whole-line comments.
const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8').split('\n').filter((line) => !line.trim().startsWith('//')).join('\n'));

const sourceFiles = (dir) => readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => join(dir, f));

test('the backup runs at most once a day: one cron, with a fixed minute and hour', () => {
  expect(config.triggers.crons).toHaveLength(1);
  expect(config.triggers.crons[0]).toMatch(/^\d{1,2} \d{1,2} \* \* \*$/);
});

test('the Worker has one bucket, the backup bucket', () => {
  expect(config.r2_buckets).toEqual([{ binding: 'BACKUPS', bucket_name: 'gym-helper-backups' }]);
});

test('only the cron handler hands the bucket out, and only to the backup', () => {
  const users = [...sourceFiles('src'), ...sourceFiles('public')].filter((file) => readFileSync(file, 'utf8').includes('BACKUPS'));
  expect(users).toEqual([join('src', 'index.js')]);
  const lines = readFileSync('src/index.js', 'utf8').split('\n').filter((line) => line.includes('BACKUPS'));
  expect(lines).toEqual([expect.stringMatching(/await backUp\(env\.DB, env\.BACKUPS, /)]);
});

test('the backup calls only list and put (Class A) and delete (free) on the bucket', () => {
  const calls = new Set([...readFileSync('src/backup.js', 'utf8').matchAll(/bucket\.(\w+)/g)].map((match) => match[1]));
  expect([...calls].sort()).toEqual(['delete', 'list', 'put']);
});

test('the backup check lists the bucket at most once a day', () => {
  const workflow = readFileSync('.github/workflows/backup-check.yml', 'utf8');
  expect([...workflow.matchAll(/- cron: '([^']+)'/g)].map((m) => m[1])).toEqual([expect.stringMatching(/^\d{1,2} \d{1,2} \* \* \*$/)]);
  expect(workflow.match(/api\.cloudflare\.com/g)).toHaveLength(1);
  expect(workflow).toContain('set -euo pipefail');
});
