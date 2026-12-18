import { defineConfig, devices } from '@playwright/test';
import { AUDIENCE, TEAM } from './test/e2e/access-team.js';

// The screen tests run against `wrangler dev`, the same Worker and static assets (with
// _headers) that production serves, with a local stand-in for the Access team.
// Phone and computer sizes are the two in DESIGN.md.
const PORT = 8799;
const ALONE = /new-version|restore/;
const PHONE = { ...devices['Pixel 7'], viewport: { width: 360, height: 800 } };
const WRANGLER = 'node_modules/.bin/wrangler';
// The app has no code that depends on the screen size: only its CSS changes, at 1000 px and on short
// screens. So every test runs at phone size, and only the tests tagged @both-sizes (the layout
// ones) run again at computer size. A run then takes about half the time.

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
    { name: 'computer', testIgnore: ALONE, grep: /@both-sizes/, use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'deploy', testMatch: /new-version/, dependencies: ['phone', 'computer'], use: PHONE },
    { name: 'restore', testMatch: /restore/, dependencies: ['deploy'], use: PHONE },
  ],
  webServer: [
    { command: 'node test/e2e/access-server.js', url: `${TEAM}/cdn-cgi/access/certs`, reuseExistingServer: !process.env.CI },
    {
      // The local binary, not npx: npx keeps a Node process of about 90 MB alive for each command.
      command: `${WRANGLER} d1 migrations apply gym-helper --local && ${WRANGLER} dev --port ${PORT} --ip 127.0.0.1 --var ACCESS_TEAM_DOMAIN:${TEAM} --var ACCESS_AUD:${AUDIENCE}`,
      url: `http://localhost:${PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
