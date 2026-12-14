import { exports } from 'cloudflare:workers';
import { expect, test } from 'vitest';

// The deployed entry point, with Access not set up (empty settings, see vitest.config.js).
test('the API answers 503 until Access is set up', async () => {
  const response = await exports.default.fetch('https://gym.example/api/me');
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: 'not-configured' });
});

test('other paths are files of public/', async () => {
  const response = await exports.default.fetch('https://gym.example/js/shared/merge.js');
  expect(response.status).toBe(200);
  expect(await response.text()).toContain('export function incomingWins');
});
