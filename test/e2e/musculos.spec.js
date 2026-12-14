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

test('the body map shades each muscle by its sets, and a muscle on it opens the same detail', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#musculos');
  const front = page.getByRole('group', { name: 'Mapa del cuerpo: frente' });
  const back = page.getByRole('group', { name: 'Mapa del cuerpo: espalda' });
  const lats = back.getByRole('button', { name: 'Dorsal ancho: 4 series' });
  const shade = (muscle) => muscle.locator('> *').first().evaluate((el) => el.style.fill);
  expect(await shade(front.getByRole('button', { name: 'Oblicuos: 0 series' }))).toBe('rgb(60, 60, 60)');
  expect(await shade(lats)).not.toBe('rgb(60, 60, 60)');
  await expect(page.locator('.legend')).toHaveText('Más seriesMenos seriesNinguna');

  await lats.locator('> *').first().click();   // one side: the middle of both is the spine
  await expect(page.locator('#mus-info').getByRole('heading')).toHaveText('Dorsal ancho');
  await expect(lats).toHaveClass(/sel/);
  await front.getByRole('button', { name: /^Cuádriceps:/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#mus-info').getByRole('heading')).toHaveText('Cuádriceps');
});

test('in the routine view the map marks main muscles lighter than secondary ones', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#musculos');
  await page.getByRole('button', { name: 'Por rutina' }).click();
  await page.getByRole('button', { name: 'Rutina B' }).click();
  const front = page.getByRole('group', { name: 'Mapa del cuerpo: frente' });
  const shade = (name) => front.getByRole('button', { name: new RegExp(`^${name}:`) }).locator('> *').first().evaluate((el) => el.style.fill);
  expect(await shade('Cuádriceps')).toBe('rgb(242, 242, 242)');
  expect(await shade('Bíceps')).toBe('rgb(138, 138, 138)');
  await expect(page.locator('.legend')).toHaveText('PrincipalSecundarioNo se trabaja');
});

// With the service worker on, the page's requests never reach page.route.
test.describe('a failed load of the drawing', () => {
  test.use({ serviceWorkers: 'block' });
  test('says so, and a tap loads it again', async ({ page, pageErrors }) => {
    pageErrors.allow(/ERR_FAILED|Failed to fetch dynamically imported module/);
    await openWith(page, plan);
    await page.route('**/js/body-map.js', (route) => route.abort());
    await page.goto('/#musculos');
    const retry = page.getByRole('button', { name: 'No se pudo cargar el mapa del cuerpo. Tocá para reintentar.' });
    await expect(retry).toBeVisible();
    await page.unroute('**/js/body-map.js');
    await retry.click();
    await expect(page.getByRole('group', { name: 'Mapa del cuerpo: frente' })).toBeVisible();
  });
});
