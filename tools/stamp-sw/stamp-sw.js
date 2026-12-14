// Writes the app version into public/sw.js: a hash of every file in its APP_FILES list.
// Run it after a change to an app file: `npm run stamp-sw`. test/repo/app-files.test.js
// fails while the version is out of date.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC_DIR = 'public';
const SW_FILE = join(PUBLIC_DIR, 'sw.js');
const VERSION_LINE = /^const VERSION = '([0-9a-f]+)';$/m;
const VERSION_LENGTH = 12;

export const appFiles = (swSource) => [...swSource.match(/const APP_FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
export const fileOf = (path) => join(PUBLIC_DIR, path === '/' ? 'index.html' : path.slice(1));
export const writtenVersion = (swSource) => swSource.match(VERSION_LINE)[1];

// The hash of the files' paths and bytes, in list order.
export function appVersion(swSource) {
  const hash = createHash('sha256');
  for (const path of appFiles(swSource)) hash.update(`${path}\0`).update(readFileSync(fileOf(path))).update('\0');
  return hash.digest('hex').slice(0, VERSION_LENGTH);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const source = readFileSync(SW_FILE, 'utf8');
  const version = appVersion(source);
  writeFileSync(SW_FILE, source.replace(VERSION_LINE, `const VERSION = '${version}';`));
  console.log(`sw.js version: ${version}`);
}
