// Cloudflare Access puts a signed token on each request (Cf-Access-Jwt-Assertion).
// The Worker checks it on every API call, also behind Access, so a wrong Access policy
// cannot open the data. The user id comes only from this token.
import { createRemoteJWKSet, jwtVerify } from 'jose';

export const TOKEN_HEADER = 'Cf-Access-Jwt-Assertion';

// A verifier for the Access team, or null when the Worker has no Access settings.
export function accessVerifier(env) {
  const team = env.ACCESS_TEAM_DOMAIN, audience = env.ACCESS_AUD;
  if (!team || !audience) return null;
  return tokenVerifier(createRemoteJWKSet(new URL(`${team}/cdn-cgi/access/certs`)), { issuer: team, audience });
}

// (request) => { userId, email } for a valid token, else null.
// `keys` is a jose key set: the team's public keys in production, a local set in tests.
export function tokenVerifier(keys, { issuer, audience }) {
  return async (request) => {
    const token = request.headers.get(TOKEN_HEADER);
    if (!token) return null;
    try {
      const { payload } = await jwtVerify(token, keys, { issuer, audience, algorithms: ['RS256'] });
      return payload.sub ? { userId: payload.sub, email: payload.email ?? null } : null;
    } catch {
      return null;
    }
  };
}
