// Test tokens signed with a local key pair. The Worker's own verifier checks them, so the tests
// run the same token check as production; only the key source differs.
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { env } from 'cloudflare:workers';
import { handleApi } from '../../src/api.js';
import { tokenVerifier, TOKEN_HEADER } from '../../src/access.js';

export const ISSUER = 'https://equipo-de-prueba.cloudflareaccess.com';
export const AUDIENCE = 'aud-de-prueba';
export const NOW_MS = Date.parse('2026-12-12T15:00:00.000Z');
export const ORIGIN = 'https://gym.example';

const teamKeys = await generateKeyPair('RS256');
const strangerKeys = await generateKeyPair('RS256');
const publicJwk = { ...(await exportJWK(teamKeys.publicKey)), kid: 'k1', alg: 'RS256' };

export const verify = tokenVerifier(createLocalJWKSet({ keys: [publicJwk] }), { issuer: ISSUER, audience: AUDIENCE });

export function token(sub, { email = `${sub}@example.com`, audience = AUDIENCE, issuer = ISSUER, expires = '1h', stranger = false } = {}) {
  const claims = sub === null ? { email } : { sub, email };
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expires)
    .sign(stranger ? strangerKeys.privateKey : teamKeys.privateKey);
}

// The log lines of the calls, by level, so a test can read what a request wrote.
export const logged = [];
const testLog = Object.fromEntries(['log', 'warn', 'error'].map((level) => [level, (text) => logged.push({ level, entry: JSON.parse(text) })]));

// One API call as `user` (a sub), through the real handler and the local D1.
export async function call(path, { user, method = 'GET', body, headers = {} } = {}) {
  const init = { method, headers: { ...headers } };
  if (user) init.headers[TOKEN_HEADER] = await token(user);
  if (body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
    init.headers = { Origin: ORIGIN, 'Content-Type': 'application/json', ...init.headers };
  }
  const response = await handleApi(new Request(`${ORIGIN}${path}`, init), env.DB, verify, NOW_MS, testLog);
  return { status: response.status, body: await response.json() };
}

export const push = (user, changes) => call('/api/changes', { user, method: 'POST', body: changes });
export const pull = (user, since = 0) => call(`/api/changes?since=${since}`, { user });

export const routine = (id, updatedAt, extra = {}) => ({ id, updatedAt, deleted: false, name: `Rutina ${id}`, order: 1, items: [], ...extra });
