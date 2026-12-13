import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

// h() and fill() skip null, false and '' but show a number, so `list.length && h(...)` puts a
// stray "0" on the screen when the list is empty. Write `list.length > 0 && h(...)`.
const APP_CODE = 'public/js';
const ZERO_CHILD = /\.length && /;

test('no screen code uses a length as a condition for a child', () => {
  const files = readdirSync(APP_CODE, { recursive: true }).filter((f) => f.endsWith('.js') && !f.startsWith('vendor'));
  const found = files.flatMap((file) => readFileSync(join(APP_CODE, file), 'utf8').split('\n')
    .map((line, i) => (ZERO_CHILD.test(line) ? `${file}:${i + 1}` : null)).filter(Boolean));
  expect(found).toEqual([]);
});
