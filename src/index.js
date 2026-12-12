// The Worker: /api/* goes to the API; every other path is a file of public/.
import { accessVerifier } from './access.js';
import { handleApi } from './api.js';

let verifier, verifierKey;

// One verifier per isolate, so the team's public keys are fetched once and cached.
function verifierFor(env) {
  const key = `${env.ACCESS_TEAM_DOMAIN}|${env.ACCESS_AUD}`;
  if (key !== verifierKey) [verifier, verifierKey] = [accessVerifier(env), key];
  return verifier;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return handleApi(request, env.DB, verifierFor(env));
    return env.ASSETS.fetch(request);
  },
};
