// The API under /api (docs/design/sync.md): GET /api/me, GET and POST /api/changes, and
// POST /api/errors for the error reports of the app (docs/design/observability.md).
import { parsePush } from './changes.js';
import { parseClientErrors } from './client-errors.js';
import { HttpError, json } from './http.js';
import { writeRequestLine } from './request-log.js';
import { userStore } from './store.js';

const ROUTES = ['/api/me', '/api/changes', '/api/errors'];

// `verify` is (request) => { userId, email } or null; null itself means Access is not set up.
// Each request writes one line to `log` (writeRequestLine), also when it fails.
export async function handleApi(request, db, verify, nowMs = Date.now(), log = console) {
  const line = { method: request.method, path: new URL(request.url).pathname };
  try {
    const response = await answer(request, db, verify, { nowMs, line, log });
    line.status = response.status;
    return response;
  } catch (error) {
    line.status = 500;
    line.exception = String(error?.message ?? error).slice(0, 200);
    throw error;
  } finally {
    writeRequestLine(log, line);
  }
}

// `ctx` is { nowMs, line, log }: the request's clock, its log line and the log.
async function answer(request, db, verify, ctx) {
  try {
    if (!verify) throw new HttpError(503, 'not-configured');
    const user = await verify(request);
    if (!user) throw new HttpError(401, 'not-logged-in');
    ctx.line.user = user.userId;
    return await route(request, userStore(db, user.userId), user, ctx);
  } catch (error) {
    if (!(error instanceof HttpError)) throw error;
    ctx.line.error = error.code;
    return json(error.status, { error: error.code });
  }
}

async function route(request, store, user, { nowMs, line, log }) {
  const url = new URL(request.url);
  const key = `${request.method} ${url.pathname}`;
  if (key === 'GET /api/me') return json(200, { userId: user.userId, email: user.email });
  if (key === 'GET /api/changes') {
    const since = parseSince(url);
    const result = await store.pull(since);
    line.pull = { since, records: countRecords(result.changes), rev: result.rev };
    return json(200, result);
  }
  if (key === 'POST /api/changes') {
    checkSameOriginJson(request, url);
    const changes = parsePush(await request.text(), nowMs);
    const result = await store.push(changes);
    line.push = { received: countRecords(changes), written: result.written, rev: result.rev };
    return json(200, result);
  }
  if (key === 'POST /api/errors') {
    checkSameOriginJson(request, url);
    const errors = parseClientErrors(await request.text());
    for (const error of errors) log.error(JSON.stringify({ clientError: { user: user.userId, ...error } }));
    line.clientErrors = errors.length;
    return json(200, { received: errors.length });
  }
  if (ROUTES.includes(url.pathname)) throw new HttpError(405, 'method-not-allowed');
  throw new HttpError(404, 'not-found');
}

const countRecords = (changes) => Object.values(changes).reduce((sum, records) => sum + records.length, 0);

function parseSince(url) {
  const text = url.searchParams.get('since') ?? '0';
  if (!/^\d{1,15}$/.test(text)) throw new HttpError(400, 'bad-since');
  return Number(text);
}

// A write from another site (CSRF) has another Origin, and a plain form cannot send JSON.
function checkSameOriginJson(request, url) {
  if (request.headers.get('Origin') !== url.origin) throw new HttpError(403, 'bad-origin');
  const type = request.headers.get('Content-Type') ?? '';
  if (!type.startsWith('application/json')) throw new HttpError(415, 'not-json');
}
