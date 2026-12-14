import { defineConfig, devices } from '@playwright/test';
import { AUDIENCE, TEAM } from './test/e2e/access-team.js';

// The screen tests run against `wrangler dev`, the same Worker and static assets (with
// _headers) that production serves, with a local stand-in for the Access team.
// Phone and computer sizes are the two in DESIGN.md.
const PORT = 8799;
const ALONE = /new-version|restore/;
const PHONE = { ...devices['Pixel 7'], viewport: { width: 360, height: 800 } };

export default defineConfig({
  testDir: 'test/e2e',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${PORT}`, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' },
  // Two tests change what every other test sees, so each runs alone, after the others:
  // new-version.spec.js writes public/sw.js to play a deploy (the dev server picks that up), and
  // restore.spec.js gives the database a new epoch.
  projects: [
    { name: 'phone', testIgnore: ALONE, use: PHONE },
    { name: 'computer', testIgnore: ALONE, use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'deploy', testMatch: /new-version/, dependencies: ['phone', 'computer'], use: PHONE },
    { name: 'restore', testMatch: /restore/, dependencies: ['deploy'], use: PHONE },
  ],
  webServer: [
    { command: 'node test/e2e/access-server.js', url: `${TEAM}/cdn-cgi/access/certs`, reuseExistingServer: !process.env.CI },
    {
      command: `npx wrangler d1 migrations apply gym-helper --local && npx wrangler dev --port ${PORT} --ip 127.0.0.1 --var ACCESS_TEAM_DOMAIN:${TEAM} --var ACCESS_AUD:${AUDIENCE}`,
      url: `http://localhost:${PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
