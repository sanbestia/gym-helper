import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Two projects: plain Node for the repo checks and the pure logic, and the Workers runtime
// (with a local D1 that has the real migrations) for the API.
export default defineConfig(async () => {
  const migrations = await readD1Migrations('./migrations');
  return {
    test: {
      projects: [
        { test: { name: 'node', include: ['test/repo/**/*.test.js', 'test/logic/**/*.test.js'] } },
        {
          plugins: [
            cloudflareTest({
              wrangler: { configPath: './wrangler.jsonc' },
              // The tests never use the live Access settings: each test that needs Access gives its own.
              // RESTORE is an empty second database, for the restore of a backup.
              miniflare: { bindings: { TEST_MIGRATIONS: migrations, ACCESS_TEAM_DOMAIN: '', ACCESS_AUD: '' }, d1Databases: { RESTORE: 'restore-test' } },
            }),
          ],
          test: { name: 'worker', include: ['test/worker/**/*.test.js'], setupFiles: ['./test/worker/apply-migrations.js'] },
        },
      ],
    },
  };
});
