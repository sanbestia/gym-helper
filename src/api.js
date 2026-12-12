// The API under /api (docs/design/sync.md): GET /api/me, GET and POST /api/changes.
import { parsePush } from './changes.js';
import { HttpError, json } from './http.js';
import { userStore } from './store.js';

// `verify` is (request) => { userId, email } or null; null itself means Access is not set up.
export async function handleApi(request, db, verify, nowMs = Date.now()) {
  try {
    if (!verify) throw new HttpError(503, 'not-configured');
    const user = await verify(request);
    if (!user) throw new HttpError(401, 'not-logged-in');
    return await route(request, userStore(db, user.userId), user, nowMs);
  } catch (error) {
    if (error instanceof HttpError) return json(error.status, { error: error.code });
    throw error;
  }
}

async function route(request, store, user, nowMs) {
  const url = new URL(request.url);
  const key = `${request.method} ${url.pathname}`;
  if (key === 'GET /api/me') return json(200, { userId: user.userId, email: user.email });
  if (key === 'GET /api/changes') return json(200, await store.pull(parseSince(url)));
  if (key === 'POST /api/changes') {
    checkSameOriginJson(request, url);
    return json(200, await store.push(parsePush(await request.text(), nowMs)));
  }
  if (['/api/me', '/api/changes'].includes(url.pathname)) throw new HttpError(405, 'method-not-allowed');
  throw new HttpError(404, 'not-found');
}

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
