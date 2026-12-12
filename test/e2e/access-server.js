// A stand-in for the Cloudflare Access team during the screen tests: it serves the public key
// at the same path as Access, and signs test tokens. The Worker checks them with its real
// verifier (src/access.js); only the key source differs from production.
import { createServer } from 'node:http';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { ACCESS_PORT, AUDIENCE, TEAM } from './access-team.js';

const keys = await generateKeyPair('RS256');
const jwks = { keys: [{ ...(await exportJWK(keys.publicKey)), kid: 'e2e', alg: 'RS256' }] };

const sign = (sub, email) => new SignJWT({ sub, email })
  .setProtectedHeader({ alg: 'RS256', kid: 'e2e' })
  .setIssuer(TEAM).setAudience(AUDIENCE).setIssuedAt().setExpirationTime('1h')
  .sign(keys.privateKey);

createServer(async (request, response) => {
  const url = new URL(request.url, TEAM);
  if (url.pathname === '/cdn-cgi/access/certs') return response.end(JSON.stringify(jwks));
  if (url.pathname === '/token' && url.searchParams.get('sub')) {
    const sub = url.searchParams.get('sub');
    return response.end(await sign(sub, `${sub}@example.com`));
  }
  response.statusCode = 404;
  response.end();
}).listen(ACCESS_PORT, '127.0.0.1');
