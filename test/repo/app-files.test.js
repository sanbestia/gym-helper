import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { appFiles as listedFiles, appVersion, fileOf, writtenVersion } from '../../tools/stamp-sw/stamp-sw.js';

const PUBLIC_DIR = 'public';
const FIRST_SCREEN_BUDGET_BYTES = 60 * 1024;   // AGENTS.md: the first screen stays under 60 KB gzip
const NOT_CACHED = ['_headers', 'sw.js'];      // read by the asset server and by the browser, not by the page

const servedFiles = () => readdirSync(PUBLIC_DIR, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => `/${relative(PUBLIC_DIR, join(entry.parentPath, entry.name)).replaceAll('\\', '/')}`);

const swSource = () => readFileSync(join(PUBLIC_DIR, 'sw.js'), 'utf8');
const appFiles = () => listedFiles(swSource());

test('the service worker caches every file that the app serves, and nothing else', () => {
  const served = servedFiles().filter((path) => !NOT_CACHED.includes(path.slice(1)));
  const cached = appFiles().map((path) => (path === '/' ? '/index.html' : path));
  expect([...cached].sort()).toEqual([...served].sort());
});

// A new version installs only when sw.js changes, so its version must follow the app files.
test('the service worker version is the hash of the app files (else run npm run stamp-sw)', () => {
  expect(writtenVersion(swSource())).toBe(appVersion(swSource()));
});

// The first screen loads the page, its style sheets and scripts, and every module that those
// scripts import statically. A module loaded with import() (uPlot) comes later.
function firstScreenFiles() {
  const page = readFileSync(join(PUBLIC_DIR, 'index.html'), 'utf8');
  const linked = [...page.matchAll(/<(?:link rel="stylesheet" href|script type="module" src)="([^"]+)"/g)].map((m) => m[1]);
  const files = new Set(['/', ...linked]);
  const queue = linked.filter((path) => path.endsWith('.js'));
  while (queue.length) {
    const path = queue.shift();
    const source = readFileSync(fileOf(path), 'utf8');
    for (const match of source.matchAll(/^\s*(?:import|export)\b[^;'"()]*?from\s+'([^']+)'|^\s*import\s+'([^']+)'/gm)) {
      const target = new URL(match[1] ?? match[2], `https://app${path}`).pathname;
      if (!files.has(target)) { files.add(target); queue.push(target); }
    }
  }
  return [...files];
}

test('the first screen fits its budget', () => {
  const files = firstScreenFiles();
  expect(files).toContain('/js/views/nueva.js');
  expect(files).not.toContain('/js/vendor/uplot.js');
  const gzipBytes = files.reduce((sum, path) => sum + gzipSync(readFileSync(fileOf(path))).length, 0);
  expect(gzipBytes).toBeLessThan(FIRST_SCREEN_BUDGET_BYTES);
});
