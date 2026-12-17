import { devices } from '@playwright/test';
import { expect, failOnPageErrors, finishEarly, logIn, openWith, readTable, test, tokenFor, TOKEN_HEADER } from './helpers.js';
import { plan } from './plan.js';

const syncBar = (page) => page.locator('#sync');
const plate = (page, label) => page.getByRole('button', { name: new RegExp(`^${label}:`) });

// A new device shows English until its first pull brings the Spanish choice.
async function syncNow(page) {
  await page.getByRole('link', { name: /^(Ajustes|Settings)$/ }).click();
  await page.getByRole('button', { name: /^(Sincronizar ahora|Sync now)$/ }).click();
  await expect(syncBar(page)).toHaveText(/^Sincronizado \d\d:\d\d$/);
}

async function finishFirstSet(page) {
  await page.getByRole('link', { name: 'Nueva sesión' }).click();
  await plate(page, 'Serie 1').click();
  await finishEarly(page);
  await expect(page.getByText('Sesión guardada.')).toBeVisible();
}

test('a phone and a computer of one user both log offline, then each sees both sessions', async ({ browser, user }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'this test opens both devices itself');
  const phoneContext = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 360, height: 800 } });
  const pcContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await logIn(phoneContext, user);
  await logIn(pcContext, user);
  const phone = await phoneContext.newPage(), pc = await pcContext.newPage();
  const checks = [failOnPageErrors(phone), failOnPageErrors(pc)];

  // The plan starts on the phone and reaches the computer through the server.
  await openWith(phone, plan, { outbox: true });
  await syncNow(phone);
  await pc.goto('/');
  await expect(pc.locator('html')).toHaveAttribute('lang', 'en');
  await syncNow(pc);
  await expect(pc.locator('html')).toHaveAttribute('lang', 'es-AR');
  await pc.getByRole('link', { name: 'Nueva sesión' }).click();
  await expect(pc.locator('.day-name')).toHaveText('Rutina A');

  await phoneContext.setOffline(true);
  await pcContext.setOffline(true);
  await finishFirstSet(phone);
  await finishFirstSet(pc);
  await expect(syncBar(phone)).toHaveText(/cambios? sin subir/);

  await phoneContext.setOffline(false);
  await pcContext.setOffline(false);
  await syncNow(phone);
  await syncNow(pc);
  await syncNow(phone);
  for (const page of [phone, pc]) {
    const sessions = await readTable(page, 'sessions');
    expect(sessions).toHaveLength(plan.sessions.length + 2);
  }
  // A second sync with nothing new leaves nothing waiting.
  await syncNow(pc);
  await expect(syncBar(pc)).toHaveText(/^Sincronizado/);
  checks.forEach((check) => check());
  await phoneContext.close();
  await pcContext.close();
});

test('a sync that ends while you type in Ajustes leaves the field alone', async ({ page }) => {
  let releaseSync;
  const syncHeld = new Promise((resolve) => { releaseSync = resolve; });
  await openWith(page, plan);
  await page.route('**/api/me', async (route) => { await syncHeld; await route.continue(); });
  await page.goto('/#ajustes');
  await page.reload();   // the sync of this page load waits for releaseSync
  await expect(syncBar(page)).toHaveText('Sincronizando…');
  const limit = page.getByLabel(/Marcar «Poco»/);
  await limit.fill('1');
  releaseSync();
  await expect(syncBar(page)).toHaveText(/^Sincronizado/);
  await expect(page.getByText(/^Entraste como /)).toBeVisible();
  await expect(limit).toBeFocused();
  const muscles = async () => (await readTable(page, 'settings')).find((s) => s.id === 'muscles');
  expect(await muscles()).toBeUndefined();
  await limit.press('End');
  await limit.press('2');
  await limit.press('Tab');
  await expect.poll(async () => (await muscles())?.lowSets).toBe(12);
});

test('Ajustes shows who is logged in, and the export has the data', async ({ page, user }) => {
  await openWith(page, plan);
  await syncNow(page);
  await expect(page.getByText(`Entraste como ${user}@example.com.`)).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar todo (JSON)' }).click();
  const file = await (await download).path();
  const data = JSON.parse(await (await import('node:fs/promises')).readFile(file, 'utf8'));
  expect(data.routines.map((r) => r.name).sort()).toEqual(['Rutina A', 'Rutina B']);
});

test('an expired login says so, and offers to log in again', async ({ page, context, pageErrors }) => {
  pageErrors.allow(/status of 401/);
  await context.setExtraHTTPHeaders({});
  await page.goto('/#ajustes');
  await expect(syncBar(page)).toHaveText('Your login expired');
  await expect(page.getByRole('link', { name: 'Log in again' })).toHaveAttribute('href', '/?entrar');
});

// Move the start day of this device's session to yesterday, as if the device was last opened then.
async function lastOpenedYesterday(page) {
  await page.evaluate(async () => {
    const day = new Date(Date.now() - 86_400_000).toLocaleDateString('sv');
    const db = await new Promise((resolve) => { const req = indexedDB.open('gym-helper'); req.onsuccess = () => resolve(req.result); });
    const store = db.transaction('drafts', 'readwrite').objectStore('drafts');
    await new Promise((resolve) => { store.get('current').onsuccess = (e) => { store.put({ ...e.target.result, day }).onsuccess = resolve; }; });
    db.close();
  });
}

test('the session in progress shows on the other device, and finishing it on one ends it on both', async ({ browser, user }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'this test opens both devices itself');
  test.setTimeout(120_000);
  const phoneContext = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 360, height: 800 } });
  const pcContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await logIn(phoneContext, user);
  await logIn(pcContext, user);
  const phone = await phoneContext.newPage(), pc = await pcContext.newPage();
  const checks = [failOnPageErrors(phone), failOnPageErrors(pc)];
  await openWith(phone, plan, { outbox: true });
  await syncNow(phone);
  await pc.goto('/');
  await syncNow(pc);
  await pc.getByRole('link', { name: 'Nueva sesión' }).click();
  await expect(pc.locator('.day-name')).toHaveText('Rutina A');

  // The computer was last opened yesterday. Before its first sync, it starts a new session of
  // its own; that one must not replace the session that the phone sent.
  await lastOpenedYesterday(pc);
  await phone.getByRole('link', { name: 'Nueva sesión' }).click();
  await plate(phone, 'Serie 1').click();
  await syncNow(phone);
  await pc.reload();
  await expect(plate(pc, 'Serie 1')).toHaveAttribute('aria-pressed', 'true');

  await phone.getByRole('link', { name: 'Nueva sesión' }).click();
  await plate(phone, 'Serie 2').click();
  await syncNow(phone);
  await syncNow(pc);
  await pc.getByRole('link', { name: 'Nueva sesión' }).click();
  await expect(plate(pc, 'Serie 2')).toHaveAttribute('aria-pressed', 'true');

  await finishEarly(pc);
  await expect(pc.getByText('Sesión guardada.')).toBeVisible();
  await syncNow(pc);
  await syncNow(phone);
  await phone.getByRole('link', { name: 'Nueva sesión' }).click();
  await expect(phone.locator('.day-name')).toHaveText('Rutina B');
  await expect(phone.getByRole('button', { name: /^Serie 1:/, pressed: true })).toHaveCount(0);
  expect((await readTable(phone, 'sessions')).filter((s) => s.routineId === 'rutina-a')).toHaveLength(2);
  checks.forEach((check) => check());
  await phoneContext.close();
  await pcContext.close();
});

test('another account on this device does not upload the data of the first one', async ({ page, context, request }) => {
  await openWith(page, plan, { outbox: true });
  await expect(syncBar(page)).toHaveText(/^Sincronizado/);
  const stranger = `t-otra-${Date.now()}`;
  await logIn(context, stranger);
  await page.getByRole('link', { name: 'Nueva sesión' }).click();
  await plate(page, 'Serie 1').click();
  await finishEarly(page);
  await page.getByRole('link', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: 'Sincronizar ahora' }).click();
  await expect(syncBar(page)).toHaveText('Otra cuenta: no se sincroniza');
  const theirs = await request.get('/api/changes?since=0', { headers: { [TOKEN_HEADER]: await tokenFor(stranger) } });
  expect((await theirs.json()).changes.sessions).toEqual([]);
});

test('Cerrar sesión deletes the device copy before it goes to the Access logout', async ({ page, pageErrors }) => {
  pageErrors.allow(/status of 404/);   // wrangler dev has no Access logout page
  await openWith(page, plan);
  await page.getByRole('link', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.getByRole('dialog', { name: '¿Cerrar sesión?' }).getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.waitForURL('**/cdn-cgi/access/logout');
  expect((await page.evaluate(() => indexedDB.databases())).map((d) => d.name)).not.toContain('gym-helper');
});

test('a new device says that it downloads the data, and shows the empty state only after the pull', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/api/changes**', async (route) => { await held; await route.continue(); });
  await page.goto('/');
  await expect(page.getByText('Downloading your data…')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to Routines' })).toHaveCount(0);
  release();
  await expect(page.getByText('You have no routines yet')).toBeVisible();
});

test('a failed first download says so, and its retry gets the data', async ({ page, pageErrors }) => {
  pageErrors.allow(/status of 500/);
  await page.route('**/api/changes**', (route) => route.fulfill({ status: 500, body: 'down' }));
  await page.goto('/');
  await expect(page.getByText('Could not download your data.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to Routines' })).toHaveCount(0);
  await page.unroute('**/api/changes**');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('You have no routines yet')).toBeVisible();
});
