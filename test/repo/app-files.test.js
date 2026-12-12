import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { expect, test } from 'vitest';

const PUBLIC_DIR = 'public';
const FIRST_SCREEN_BUDGET_BYTES = 60 * 1024;   // AGENTS.md: the first screen stays under 60 KB gzip
const NOT_CACHED = ['_headers', 'sw.js'];      // read by the asset server and by the browser, not by the page

const servedFiles = () => readdirSync(PUBLIC_DIR, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => `/${relative(PUBLIC_DIR, join(entry.parentPath, entry.name)).replaceAll('\\', '/')}`);

const appFiles = () => {
  const source = readFileSync(join(PUBLIC_DIR, 'sw.js'), 'utf8');
  const list = source.match(/const APP_FILES = \[([\s\S]*?)\];/)[1];
  return [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
};

const fileOf = (path) => join(PUBLIC_DIR, path === '/' ? 'index.html' : path.slice(1));

test('the service worker caches every file that the app serves, and nothing else', () => {
  const served = servedFiles().filter((path) => !NOT_CACHED.includes(path.slice(1)));
  const cached = appFiles().map((path) => (path === '/' ? '/index.html' : path));
  expect([...cached].sort()).toEqual([...served].sort());
});

test('the app files fit the first-screen budget', () => {
  const gzipBytes = appFiles().reduce((sum, path) => sum + gzipSync(readFileSync(fileOf(path))).length, 0);
  expect(gzipBytes).toBeLessThan(FIRST_SCREEN_BUDGET_BYTES);
});
