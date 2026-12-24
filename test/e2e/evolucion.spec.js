import { session } from '../logic/sample-plan.js';
import { expect, openWith, test } from './helpers.js';
import { plan } from './plan.js';

const bench = (date, kg) => session('rutina-a', date, undefined, { routineName: 'Rutina A', items: [
  { exercise: 'press-banca', name: 'Press de banca', feel: null, sets: [{ kg, reps: 10 }, { kg: kg - 2.5, reps: 10 }] }] });
const history = [bench('2026-09-20', 40), bench('2026-10-01', 42.5), bench('2026-11-15', 45), bench('2026-12-08', 47.5)];
const row = (page, name) => page.locator('#v-evolucion .item').filter({ hasText: name });

// The periods count back from today, so the tests hold today close to the dates of the sessions.
test.beforeEach(({ page }) => page.clock.setFixedTime('2026-12-10T12:00:00-03:00'));

test('the list shows each exercise once, with its last value and the change in the period', async ({ page }) => {
  await openWith(page, { ...plan, sessions: history });
  await page.goto('/#evolucion');
  await expect(row(page, 'Press de banca')).toContainText('47,5 kg');
  await expect(row(page, 'Press de banca')).toContainText('▲ +7,5 kg en 3 meses');
  await expect(row(page, 'Sentadilla')).toContainText('Nunca registrado');
  await page.getByRole('button', { name: '1 año' }).click();
  await expect(row(page, 'Press de banca')).toContainText('▲ +7,5 kg en 1 año');
  await page.getByLabel('Buscar ejercicio').fill('banca');
  await expect(page.locator('#v-evolucion .item')).toHaveCount(1);
});

test('the detail has a summary, a chart with a dashed break, and every session', { tag: '@both-sizes' }, async ({ page }) => {
  await openWith(page, { ...plan, sessions: history });
  await page.goto('/#evolucion');
  await page.getByRole('link', { name: /Press de banca/ }).click();
  await expect(page.locator('.summary')).toContainText('Al inicio: 40 kg (20 sep 2026)');
  await expect(page.locator('.summary')).toContainText('▲ +7,5 kg (+19 %)');
  await expect(page.locator('.chart-box canvas')).toHaveCount(1);
  await expect(page.getByRole('img', { name: /Peso máximo de Press de banca: de 40 kg/ })).toBeVisible();
  await expect(page.getByText('Línea punteada: más de 3 semanas sin hacer este ejercicio.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sesiones del período (4)' })).toBeVisible();

  const box = await page.locator('.chart-box .u-over').boundingBox();
  await page.mouse.click(box.x + box.width - 4, box.y + box.height / 2);
  await expect(page.locator('#evo-point')).toContainText('8 dic 2026 · Rutina A');

  await page.getByRole('button', { name: 'Volumen (kg × reps)' }).click();
  await expect(page.locator('.chart-t')).toHaveText('Volumen (kg × reps) de cada sesión (kg)');
});

test('a period with no sessions asks for a longer one', async ({ page }) => {
  await openWith(page, { ...plan, sessions: [bench('2025-06-01', 40), ...plan.sessions] });
  await page.goto('/#evolucion/sentadilla');
  await expect(page.locator('.summary')).toContainText('Una sola sesión: 60 kg');
  await page.goto('/#evolucion/press-banca');
  await expect(page.locator('.summary')).toContainText('Una sola sesión');
  await page.getByRole('button', { name: '3 meses' }).click();
  await page.goto('/#evolucion/dominadas');
  await expect(page.getByText('No hay sesiones de este ejercicio en 3 meses. Elegí un período más largo.')).toBeVisible();
});

// With the service worker on, the page's requests never reach page.route.
test.describe('a failed load of the chart code', () => {
  test.use({ serviceWorkers: 'block' });
  test('says so, and a tap loads it again', async ({ page, pageErrors }) => {
    pageErrors.allow(/ERR_FAILED|Failed to fetch dynamically imported module/);
    await openWith(page, { ...plan, sessions: history });
    await page.route('**/js/vendor/uplot.js', (route) => route.abort());
    await page.goto('/#evolucion');
    await page.getByRole('link', { name: /Press de banca/ }).click();
    const retry = page.getByRole('button', { name: 'No se pudo cargar el gráfico. Tocá para reintentar.' });
    await expect(retry).toBeVisible();
    await page.unroute('**/js/vendor/uplot.js');
    await retry.click();
    await expect(page.locator('.chart-box canvas')).toHaveCount(1);
  });
});
