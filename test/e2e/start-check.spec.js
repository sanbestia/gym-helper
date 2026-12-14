import { expect, test } from './helpers.js';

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
