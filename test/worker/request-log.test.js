import { beforeEach, describe, expect, test } from 'vitest';
import { call, logged, push, pull, routine } from './helpers.js';

beforeEach(() => { logged.length = 0; });
const apiLines = () => logged.filter((l) => 'api' in l.entry);

describe('the log line of each API request', () => {
  test('a push and a pull each write one line with counts, and no record content', async () => {
    const r = routine('r1', '2026-12-01T10:00:00Z', { name: 'Rutina secreta' });
    await push('log-a', { routines: [r] });
    await pull('log-a');
    expect(apiLines()).toEqual([
      { level: 'log', entry: { api: { method: 'POST', path: '/api/changes', user: 'log-a', push: { received: 1, written: 1, rev: 1 }, status: 200 } } },
      { level: 'log', entry: { api: { method: 'GET', path: '/api/changes', user: 'log-a', pull: { since: 0, records: 1, rev: 1 }, status: 200 } } },
    ]);
    expect(JSON.stringify(logged)).not.toContain('Rutina secreta');
  });

  test('a refused request names its error; an expired login is not a warning', async () => {
    await call('/api/changes?since=x', { user: 'log-b' });
    await call('/api/me');
    expect(apiLines().map(({ level, entry }) => [level, entry.api.status, entry.api.error])).toEqual([
      ['warn', 400, 'bad-since'],
      ['log', 401, 'not-logged-in'],
    ]);
  });
});
