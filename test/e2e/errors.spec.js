import { expect, openWith, test } from './helpers.js';
import { plan } from './plan.js';

const queued = (page) => page.evaluate(async () => {
  const db = await new Promise((resolve) => { const req = indexedDB.open('gym-helper'); req.onsuccess = () => resolve(req.result); });
  const errors = await new Promise((resolve) => { const req = db.transaction('meta').objectStore('meta').get('errors'); req.onsuccess = () => resolve(req.result ?? []); });
  db.close();
  return errors;
});

test('an error while offline waits on the device and goes to the Worker after the next sync', async ({ page, context, pageErrors }) => {
  pageErrors.allow(/a test error/);
  await openWith(page, plan);
  await expect(page.locator('#sync')).toHaveText(/^Sincronizado/);

  await context.setOffline(true);
  await page.evaluate(() => { setTimeout(() => { throw new Error('a test error'); }); });
  await expect.poll(() => queued(page)).toEqual([expect.objectContaining({ message: 'a test error', where: 'window', count: 1 })]);

  await context.setOffline(false);
  const sent = page.waitForRequest((request) => request.url().endsWith('/api/errors') && request.method() === 'POST');
  await page.getByRole('link', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: 'Sincronizar ahora' }).click();
  const body = (await sent).postDataJSON();
  expect(body.errors).toEqual([expect.objectContaining({ message: 'a test error', where: 'window' })]);
  await expect.poll(() => queued(page)).toEqual([]);
});
