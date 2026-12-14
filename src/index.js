// The Worker: /api/* goes to the API; every other path is a file of public/.
import { accessVerifier } from './access.js';
import { handleApi } from './api.js';
import { backUp, LARGE_BACKUP_BYTES } from './backup.js';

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

  // The cron trigger of wrangler.jsonc. A failed copy throws, so Cloudflare marks the run as
  // failed in the Worker's Cron Events and in Workers Logs.
  async scheduled(controller, env) {
    const result = await backUp(env.DB, env.BACKUPS, new Date(controller.scheduledTime));
    console.log(JSON.stringify({ backup: result }));
    if (result.bytes > LARGE_BACKUP_BYTES) console.warn(`backup: ${result.bytes} bytes, near the CPU limit of Workers Free (docs/design/backup.md)`);
  },
};
