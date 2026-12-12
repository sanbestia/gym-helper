import { session } from '../logic/sample-plan.js';
import { expect, openWith, test } from './helpers.js';
import { plan } from './plan.js';

const row = (page, name) => page.locator('#v-musculos .item').filter({ hasText: name });

test('the rotation view lists the gaps first, with a text badge, and tells who works a muscle', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#musculos');
  await expect(page.locator('.status.warnbox')).toContainText('músculos sin trabajo');
  await expect(page.locator('.status.warnbox')).toContainText('(menos de 6 series)');
  await expect(row(page, 'Pectorales')).toContainText('! Poco');
  await expect(row(page, 'Oblicuos')).toContainText('! Sin trabajo');
  await row(page, 'Dorsal ancho').click();
  const info = page.locator('#mus-info');
  await expect(info.getByRole('heading')).toHaveText('Dorsal ancho');
  await expect(info).toContainText('4 series');
  await expect(info).toContainText('Remo con mancuernas · principal · Rutina A, 2 series');
  await expect(info).toContainText('Dominadas · principal · Rutina B, 2 series');
});

test('the limit of Ajustes changes the badges', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#ajustes');
  await page.getByLabel(/Marcar «Poco»/).fill('3');
  await page.getByLabel(/Marcar «Poco»/).press('Tab');
  await page.goto('/#musculos');
  await expect(row(page, 'Pectorales')).not.toContainText('! Poco');
  await expect(page.locator('.status.warnbox')).toContainText('(menos de 3 series)');
});

test('the routine view marks main and secondary muscles', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#musculos');
  await page.getByRole('button', { name: 'Por rutina' }).click();
  await page.getByRole('button', { name: 'Rutina B' }).click();
  await expect(row(page, 'Cuádriceps')).toContainText('Principal · 3 series');
  await expect(row(page, 'Bíceps')).toContainText('Secundario · 1 serie');
});

test('the last 7 days say so when there are no sessions', async ({ page }) => {
  await openWith(page, { ...plan, sessions: [] });
  await page.goto('/#musculos');
  await page.getByRole('button', { name: 'Últimos 7 días' }).click();
  await expect(page.getByText(/No hay sesiones del/)).toBeVisible();
});

test('the last 7 days count the real sets', async ({ page }) => {
  await page.goto('/');
  const today = await page.evaluate(() => new Date().toLocaleDateString('sv'));
  await openWith(page, { ...plan, sessions: [session('rutina-b', today, undefined, { routineName: 'Rutina B',
    items: [{ exercise: 'sentadilla', name: 'Sentadilla', feel: null, sets: [{ kg: 60, reps: 8 }, { kg: 60, reps: 8 }] }] })] });
  await page.goto('/#musculos');
  await page.getByRole('button', { name: 'Últimos 7 días' }).click();
  await expect(row(page, 'Cuádriceps')).toContainText('2');
  await expect(page.locator('#v-musculos .item').first()).toContainText(/Cuádriceps|Glúteo mayor/);
});
