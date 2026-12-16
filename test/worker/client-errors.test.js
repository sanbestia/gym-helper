import { beforeEach, describe, expect, test } from 'vitest';
import { MAX_ERRORS } from '../../src/client-errors.js';
import { call, logged } from './helpers.js';

beforeEach(() => { logged.length = 0; });
const apiLines = () => logged.filter((l) => 'api' in l.entry);

describe('the error reports of the app', () => {
  test('each report becomes one error line with the user id; unknown fields are dropped', async () => {
    const report = { message: 'x is undefined', stack: 'at render (/js/views/nueva.js:12:3)', where: 'window', at: '2026-12-12T14:00:00.000Z', page: '#nueva', count: 2, extra: 'dropped' };
    expect(await call('/api/errors', { user: 'log-c', method: 'POST', body: { errors: [report] } })).toEqual({ status: 200, body: { received: 1 } });
    const { extra, ...kept } = report;
    expect(logged.filter((l) => 'clientError' in l.entry)).toEqual([{ level: 'error', entry: { clientError: { user: 'log-c', ...kept } } }]);
    expect(apiLines()[0].entry.api).toMatchObject({ path: '/api/errors', clientErrors: 1, status: 200 });
  });

  test('a report needs a login, the same origin, a message, and at most the limit of reports', async () => {
    const one = { message: 'boom' };
    expect((await call('/api/errors', { method: 'POST', body: { errors: [one] } })).status).toBe(401);
    expect((await call('/api/errors', { user: 'log-d', method: 'POST', body: { errors: [one] }, headers: { Origin: 'https://other.example' } })).status).toBe(403);
    expect((await call('/api/errors', { user: 'log-d', method: 'POST', body: { errors: [{ stack: 'no message' }] } })).status).toBe(400);
    expect((await call('/api/errors', { user: 'log-d', method: 'POST', body: { errors: Array(MAX_ERRORS + 1).fill(one) } })).status).toBe(400);
    expect(logged.filter((l) => 'clientError' in l.entry)).toEqual([]);
  });
});
