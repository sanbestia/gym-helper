import { session } from '../logic/sample-plan.js';
import { expect, openWith, readTable, test } from './helpers.js';
import { plan } from './plan.js';

const withSessions = (sessions) => ({ ...plan, sessions });

test('with no sessions it points to Nueva sesión', async ({ page }) => {
  await openWith(page, withSessions([]));
  await page.goto('/#registro');
  await expect(page.getByText('Todavía no hay sesiones.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ir a Nueva sesión' })).toBeVisible();
});

test('sessions are grouped by month, newest first, with the routine name of that day', async ({ page }) => {
  const november = session('rutina-a', '2026-11-20', undefined, { routineName: 'Rutina A vieja', items: [
    { exercise: 'press-banca', name: 'Press de banca', feel: null, sets: [{ kg: 35, reps: 10 }, { kg: 35, reps: 10 }] },
    { exercise: 'intervalos', name: 'Intervalos', feel: null, sets: [{ part: 'work', kmh: 12, min: 2 }] },
  ] });
  await openWith(page, withSessions([...plan.sessions, november]));
  await page.goto('/#registro');
  await expect(page.locator('#v-registro h2')).toHaveText(['Diciembre 2026', 'Noviembre 2026']);
  const rows = page.locator('#v-registro .item');
  await expect(rows.nth(0)).toContainText('Rutina B');
  await expect(rows.nth(2)).toContainText('Rutina A vieja');
  await expect(rows.nth(2)).toContainText('1 ejercicio · 2 series · Intervalos');
});

test('a set can be corrected, and the session can be deleted', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#registro');
  await page.getByRole('link', { name: /Rutina A/ }).click();
  await expect(page.getByText('Cómo estuvo: Desafiante')).toBeVisible();
  await page.getByRole('button', { name: '40 kg × 9' }).click();
  const dialog = page.getByRole('dialog', { name: 'Corregir serie' });
  await dialog.getByLabel('Repeticiones').fill('10');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('button', { name: '40 kg × 10' })).toHaveCount(2);
  const fixed = (await readTable(page, 'sessions')).find((s) => s.routineId === 'rutina-a');
  expect(fixed.items[0].sets).toEqual([{ kg: 40, reps: 10 }, { kg: 40, reps: 10 }]);

  await page.getByRole('button', { name: 'Borrar sesión' }).click();
  await page.getByRole('dialog', { name: '¿Borrar esta sesión?' }).getByRole('button', { name: 'Borrar sesión' }).click();
  await expect(page).toHaveURL(/#registro$/);
  await expect(page.locator('#v-registro .item')).toHaveCount(1);
  expect((await readTable(page, 'sessions')).find((s) => s.routineId === 'rutina-a').deleted).toBe(true);
});

test('the list shows 40 sessions, then the rest on demand', async ({ page }) => {
  const many = Array.from({ length: 43 }, (_, i) => session('rutina-b', `2026-${String(1 + Math.floor(i / 4)).padStart(2, '0')}-${String(1 + (i % 4) * 7).padStart(2, '0')}`,
    undefined, { routineName: 'Rutina B', items: [{ exercise: 'sentadilla', name: 'Sentadilla', feel: null, sets: [{ kg: 60, reps: 8 }] }] }));
  await openWith(page, withSessions(many));
  await page.goto('/#registro');
  await expect(page.locator('#v-registro .item')).toHaveCount(40);
  await page.getByRole('button', { name: 'Ver 3 sesiones más' }).click();
  await expect(page.locator('#v-registro .item')).toHaveCount(43);
});
