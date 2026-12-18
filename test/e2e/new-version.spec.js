import { readFileSync, writeFileSync } from 'node:fs';
import { expect, hold, openWith, test } from './helpers.js';
import { plan } from './plan.js';

const NEW_VERSION = 'fffffffffff1';
const cacheNames = (page) => page.evaluate(() => caches.keys());

const comeBackOnScreen = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
const samePage = (page) => page.evaluate(() => window.samePage === true);

// A deploy, played by writing another version into public/sw.js for the length of the test.
// Playwright cannot route the browser's own fetch of sw.js. The dev server picks up the
// change, which can break a test that runs at that moment, so this file runs in its own
// project, after all the others (playwright.config.js). A file left changed fails
// test/repo/app-files.test.js.
test('a new version starts by itself at the next safe moment, keeps the place, and says so', async ({ page }) => {
  await openWith(page, plan);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const oldCaches = await cacheNames(page);
  await page.locator('.day-name').click();   // a tap: from now on only the safe moments count
  await page.evaluate(() => { window.samePage = true; window.scrollTo(0, 150); });
  const scrollY = await page.evaluate(() => window.scrollY);

  const original = readFileSync('public/sw.js', 'utf8');
  writeFileSync('public/sw.js', original.replace(/const VERSION = '[0-9a-f]+';/, `const VERSION = '${NEW_VERSION}';`));
  try {
    // The dev server can take a moment to serve the new file.
    await expect.poll(async () => page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration.update().catch(() => {});
      return registration.waiting?.state ?? null;
    }), { timeout: 15_000 }).toBe('installed');
    await checkSwitch(page, oldCaches, scrollY);
  } finally {
    writeFileSync('public/sw.js', original);
  }
});

// The served sw.js stays the new one until these checks end: the original back in place would be
// one more new version, which the reloaded page would switch to.
async function checkSwitch(page, oldCaches, scrollY) {
  const notice = page.getByRole('status').filter({ hasText: 'App actualizada' });
  expect(await cacheNames(page)).toEqual(expect.arrayContaining([...oldCaches, `app-${NEW_VERSION}`]));
  expect(await samePage(page)).toBe(true);   // installed while on screen: it waits

  // Back on screen in the middle of an edit: still not now.
  await hold(page, page.getByRole('button', { name: /^Serie 1:/ }));
  await expect(page.getByRole('dialog')).toBeVisible();
  await comeBackOnScreen(page);
  await page.waitForTimeout(500);
  expect(await samePage(page)).toBe(true);
  await page.keyboard.press('Escape');

  const reloaded = page.waitForEvent('load');
  await comeBackOnScreen(page);
  await reloaded;
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('Ya tenés la versión nueva.');
  await expect.poll(() => cacheNames(page)).toEqual([`app-${NEW_VERSION}`]);
  await expect(page.locator('.day-name')).toHaveText('Rutina A');
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  await expect(notice).toHaveCount(0, { timeout: 6000 });
}

test('a version that installs before the first tap starts at once', async ({ page }) => {
  await openWith(page, plan);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const original = readFileSync('public/sw.js', 'utf8');
  writeFileSync('public/sw.js', original.replace(/const VERSION = '[0-9a-f]+';/, `const VERSION = '${NEW_VERSION}';`));
  try {
    let reloaded = false;
    const load = page.waitForEvent('load').then(() => { reloaded = true; });
    for (let tries = 0; tries < 30 && !reloaded; tries += 1) {   // the dev server can take a moment
      await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update())).catch(() => {});
      await page.waitForTimeout(500);
    }
    await load;
    await expect(page.getByRole('status').filter({ hasText: 'App actualizada' })).toBeVisible();
    await expect.poll(() => cacheNames(page)).toEqual([`app-${NEW_VERSION}`]);
  } finally {
    writeFileSync('public/sw.js', original);
  }
});

test('an old tab lets a newer version upgrade the device database, and reloads', async ({ page, context }) => {
  await openWith(page, plan);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const reloaded = page.waitForEvent('load');
  const newer = await context.newPage();
  // The service worker answers every page load with the app, which would open the database too.
  // `?entrar` goes to the network (docs/design/sync.md), so this tab is a plain file of the origin.
  await newer.goto('/icon.svg?entrar');
  const upgraded = await newer.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('gym-helper', 99);
    req.onsuccess = () => { req.result.close(); resolve(true); };
    req.onerror = () => reject(req.error);
  }));
  expect(upgraded).toBe(true);
  await reloaded;
});
