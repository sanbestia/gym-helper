import { expect } from '@playwright/test';

// Open the app, let it make its empty device store, then put `data` in it and reload.
export async function openWith(page, data) {
  await page.goto('/');
  await expect(page.getByText('Todavía no tenés rutinas')).toBeVisible();
  await page.evaluate(async (records) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('gym-helper');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction(Object.keys(records), 'readwrite');
    for (const [table, list] of Object.entries(records)) for (const r of list) tx.objectStore(table).put(r);
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
    db.close();
  }, data);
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

// Hold a plate for longer than the 1 second hold.
export async function hold(page, locator) {
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1200);
  await page.mouse.up();
}

export function failOnPageErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return () => expect(errors).toEqual([]);
}
