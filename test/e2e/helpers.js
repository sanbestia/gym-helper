import { randomUUID } from 'node:crypto';
import { test as base, expect } from '@playwright/test';
import { TEAM } from './access-team.js';

export { expect };
export const TOKEN_HEADER = 'Cf-Access-Jwt-Assertion';

// A token for `sub`, signed by the local stand-in for Access.
export async function tokenFor(sub) {
  const response = await fetch(`${TEAM}/token?sub=${encodeURIComponent(sub)}`);
  return response.text();
}

// Log a browser context in as `sub`, the way Access adds its token to every request.
export async function logIn(context, sub) {
  await context.setExtraHTTPHeaders({ [TOKEN_HEADER]: await tokenFor(sub) });
}

// Each test is a new user, so the server data of one test never meets another.
// Each test also fails on a page error or a console error, unless it allows that one
// with `pageErrors.allow(/.../)`.
export const test = base.extend({
  user: [async ({ context }, use) => {
    const sub = `t-${randomUUID()}`;
    await logIn(context, sub);
    await use(sub);
  }, { auto: true }],
  pageErrors: [async ({ page }, use) => {
    const allowed = [];
    const check = failOnPageErrors(page, { test: (text) => allowed.some((re) => re.test(text)) });
    await use({ allow: (re) => allowed.push(re) });
    check();
  }, { auto: true }],
});

// The screen tests read the Spanish texts, so `openWith` chooses Spanish unless `data` has a
// language setting. language.spec.js tests the default (English) and the choice.
export const SPANISH = { id: 'language', deleted: false, lang: 'es-AR', updatedAt: '2026-01-01T00:00:00.000Z' };

// Open the app, let it make its empty device store, then put `data` in it and reload.
// With `outbox`, the records also wait for the next sync, as if this device had made them.
export async function openWith(page, data, { outbox = false } = {}) {
  await page.goto('/');
  await expect(page.locator('#v-nueva .empty a[href="#rutinas"]')).toBeVisible();
  const settings = data.settings ?? [];
  if (!settings.some((s) => s.id === 'language')) data = { ...data, settings: [...settings, SPANISH] };
  await page.evaluate(async ([records, withOutbox]) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('gym-helper');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction([...Object.keys(records), 'meta'], 'readwrite');
    const keys = [];
    for (const [table, list] of Object.entries(records)) {
      for (const r of list) { tx.objectStore(table).put(r); keys.push(`${table}:${r.id}`); }
    }
    if (withOutbox) tx.objectStore('meta').put(keys, 'outbox');
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
    db.close();
  }, [data, outbox]);
  await page.reload();
}

export async function readTable(page, table) {
  return page.evaluate(async (name) => {
    const db = await new Promise((resolve) => { const req = indexedDB.open('gym-helper'); req.onsuccess = () => resolve(req.result); });
    const all = await new Promise((resolve) => { const req = db.transaction(name).objectStore(name).getAll(); req.onsuccess = () => resolve(req.result); });
    db.close();
    return all;
  }, table);
}

// Finish a session that still has sets left: Terminar sesión, then confirm in the early finish dialog.
export async function finishEarly(page) {
  await page.getByRole('button', { name: 'Terminar sesión' }).click();
  await page.getByRole('dialog', { name: '¿Terminar la sesión antes?' }).getByRole('button', { name: 'Terminar igual' }).click();
}

// Hold a plate for longer than the 0.7 second hold.
// hover() first scrolls the element into view, waits until it is still, and checks that nothing
// (such as the sticky header) covers the point that the press uses.
export async function hold(page, locator) {
  await locator.hover();
  await page.mouse.down();
  await page.waitForTimeout(1200);
  await page.mouse.up();
}

// `allowed` is for a test that expects one error, such as the 401 of an expired login.
export function failOnPageErrors(page, allowed = null) {
  const errors = [];
  page.on('pageerror', (e) => { if (!allowed?.test(e.message)) errors.push(e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && !allowed?.test(m.text())) errors.push(m.text()); });
  return () => expect(errors).toEqual([]);
}
