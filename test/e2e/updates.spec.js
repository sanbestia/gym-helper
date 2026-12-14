import { readFileSync, writeFileSync } from 'node:fs';
import { expect, openWith, test } from './helpers.js';
import { plan } from './plan.js';

const NEW_VERSION = 'fffffffffff1';
const cacheNames = (page) => page.evaluate(() => caches.keys());

// A deploy, played by writing another version into public/sw.js for the length of the test.
// Playwright cannot route the browser's own fetch of sw.js. A file left changed fails
// test/repo/app-files.test.js. Only one project runs this, so two copies never write the file.
test('a new version waits until the user taps Update, then the page runs it', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'this test changes public/sw.js');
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

test('an app that does not start says so after a while, and offers a reload', async ({ page, pageErrors }) => {
  pageErrors.allow(/404|Failed to fetch dynamically imported module|Failed to load module script/);
  await page.clock.install();
  await page.route('**/js/app.js', (route) => route.fulfill({ status: 404, body: 'missing' }));
  await page.goto('/');
  await page.clock.fastForward(9000);
  await expect(page.getByRole('alert')).toContainText('La app no arrancó.');

  await page.unroute('**/js/app.js');
  await page.getByRole('button', { name: 'Recargar' }).click();
  await expect(page.locator('#v-nueva .empty a[href="#rutinas"]')).toBeVisible();
  await page.clock.fastForward(9000);
  await expect(page.getByText('La app no arrancó.')).toHaveCount(0);
});
