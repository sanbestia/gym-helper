import { expect, openWith, readTable, test } from './helpers.js';
import { plan } from './plan.js';

const ENGLISH = { id: 'language', deleted: false, lang: 'en', updatedAt: '2026-01-01T00:00:00.000Z' };
const languageSetting = async (page) => (await readTable(page, 'settings')).find((s) => s.id === 'language')?.lang;

test('a new device shows the app in English', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#title')).toHaveText('New session');
  await expect(page.getByRole('link', { name: 'Routines', exact: true })).toBeVisible();
  await expect(page.getByText('You have no routines yet')).toBeVisible();
});

test('Settings switches the language, and the choice stays after a reload', async ({ page }) => {
  await openWith(page, { ...plan, settings: [ENGLISH] });
  await expect(page.getByText('Next in the rotation · 2 of 2')).toBeVisible();
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Español (Argentina)' }).check();
  await expect(page.locator('#title')).toHaveText('Ajustes');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-AR');
  await expect(page.getByRole('radio', { name: 'Español (Argentina)' })).toBeChecked();
  await expect.poll(() => languageSetting(page)).toBe('es-AR');

  await page.reload();
  await expect(page.locator('#title')).toHaveText('Ajustes');
  await page.getByRole('link', { name: 'Nueva sesión' }).click();
  await expect(page.getByText('Siguiente en la rotación · 2 de 2')).toBeVisible();

  await page.getByRole('link', { name: 'Ajustes' }).click();
  await page.getByRole('radio', { name: 'English' }).check();
  await expect(page.locator('#title')).toHaveText('Settings');
  await expect(page.getByRole('link', { name: 'Log', exact: true })).toBeVisible();
  await expect.poll(() => languageSetting(page)).toBe('en');
});

test('numbers use the decimal mark of the language', async ({ page }) => {
  await openWith(page, { ...plan, settings: [ENGLISH] });
  await page.getByRole('link', { name: 'Muscles' }).click();
  await expect(page.getByText(/Main = 1 set, secondary = 0.5\./)).toBeVisible();
});

test('in English, the exercise search also finds a built-in by its Spanish name', async ({ page }) => {
  await openWith(page, { ...plan, settings: [ENGLISH] });
  await page.getByRole('button', { name: 'Add exercise to this session' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add exercise' });
  await dialog.getByLabel('Search by name').fill('remo sentado');
  await expect(dialog.locator('.item .t')).toHaveText(['Seated cable row']);
});
