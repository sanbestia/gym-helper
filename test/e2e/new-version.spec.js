import { readFileSync, writeFileSync } from 'node:fs';
import { expect, openWith, test } from './helpers.js';
import { plan } from './plan.js';

const NEW_VERSION = 'fffffffffff1';
const cacheNames = (page) => page.evaluate(() => caches.keys());

// A deploy, played by writing another version into public/sw.js for the length of the test.
// Playwright cannot route the browser's own fetch of sw.js. The dev server picks up the
// change, which can break a test that runs at that moment, so this file runs in its own
// project, after all the others (playwright.config.js). A file left changed fails
// test/repo/app-files.test.js.
test('a new version waits until the user taps Update, then the page runs it', async ({ page }) => {
  await openWith(page, plan);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const oldCaches = await cacheNames(page);
  const bar = page.getByRole('status').filter({ hasText: 'Hay una versión nueva de la app.' });

  const original = readFileSync('public/sw.js', 'utf8');
  writeFileSync('public/sw.js', original.replace(/const VERSION = '[0-9a-f]+';/, `const VERSION = '${NEW_VERSION}';`));
  try {
    // The app asks for updates when it comes back on screen; the dev server can take a moment.
    await expect.poll(async () => {
      await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
      return bar.count();
    }, { timeout: 15_000 }).toBe(1);
  } finally {
    writeFileSync('public/sw.js', original);
  }
  await expect(bar).toBeVisible();
  expect(await cacheNames(page)).toEqual(expect.arrayContaining([...oldCaches, `app-${NEW_VERSION}`]));
  await expect(page.locator('.day-name')).toHaveText('Rutina A');   // nothing reloaded by itself

  const reloaded = page.waitForEvent('load');
  await bar.getByRole('button', { name: 'Actualizar' }).click();
  await reloaded;
  await expect.poll(() => cacheNames(page)).toEqual([`app-${NEW_VERSION}`]);
  await expect(page.locator('.day-name')).toHaveText('Rutina A');
  await expect(bar).toHaveCount(0);
});
