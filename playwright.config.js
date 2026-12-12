import { defineConfig, devices } from '@playwright/test';

// The screen tests run against `wrangler dev`, the same Worker and static assets (with
// _headers) that production serves. Phone and computer sizes are the two in DESIGN.md.
const PORT = 8799;

export default defineConfig({
  testDir: 'test/e2e',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${PORT}`, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 800 } } },
    { name: 'computer', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `npx wrangler dev --port ${PORT} --ip 127.0.0.1`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
