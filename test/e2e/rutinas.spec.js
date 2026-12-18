import { expect, openWith, readTable, test } from './helpers.js';
import { plan } from './plan.js';

const rows = (page) => page.locator('#v-rutinas .sort-row');
const handle = (page, name) => page.getByRole('button', { name: new RegExp(`^Mover ${name}\\.`) });
const toastText = (page) => page.getByRole('status').filter({ hasText: /./ }).last();

test('the list is the rotation, and Arrow Up on a handle moves a routine', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#rutinas');
  await expect(rows(page)).toHaveText([/^1\. Rutina B/, /^2\. Rutina A.*Siguiente/]);
  await expect(rows(page).nth(1)).toContainText('2 ejercicios · Intervalos');
  await handle(page, 'Rutina A').focus();
  await page.keyboard.press('ArrowUp');
  await expect(rows(page)).toHaveText([/^1\. Rutina A/, /^2\. Rutina B/]);
  await expect(handle(page, 'Rutina A')).toBeFocused();
  await expect(page.locator('#live')).toHaveText('Rutina A: posición 1 de 2.');
  await page.reload();
  await expect(rows(page)).toHaveText([/^1\. Rutina A/, /^2\. Rutina B/]);
});

test('a drag by the handle moves a routine only after the hold time', { tag: '@both-sizes' }, async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#rutinas');
  const from = await handle(page, 'Rutina A').boundingBox();
  const to = await rows(page).first().boundingBox();
  const grab = async () => {
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
  };
  await grab();
  await page.mouse.move(from.x + from.width / 2, to.y + 2, { steps: 4 });
  await page.mouse.up();
  await expect(rows(page)).toHaveText([/^1\. Rutina B/, /^2\. Rutina A/]);

  await grab();
  await page.waitForTimeout(450);
  const top = await rows(page).first().boundingBox();
  await page.mouse.move(from.x + from.width / 2, top.y + 2, { steps: 8 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect(rows(page)).toHaveText([/^1\. Rutina A/, /^2\. Rutina B/]);
});

test('the editor changes the name, a target and the number of sets', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#rutinas');
  await page.getByRole('link', { name: /Rutina A/ }).click();
  await page.getByLabel('Nombre de la rutina').fill('Rutina Empuje');
  await page.getByLabel('Nombre de la rutina').press('Tab');
  await expect(toastText(page)).toHaveText('Nombre guardado. Las sesiones pasadas conservan el nombre anterior.');

  const bench = page.locator('.sort-row').filter({ hasText: 'Press de banca' });
  await bench.getByRole('button', { name: /^Objetivo de la serie 3: 37,5 kg × 10/ }).click();
  await page.getByLabel(/^Peso/).fill('40');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(bench.getByRole('button', { name: /^Objetivo de la serie 3: 40 kg × 10/ })).toBeVisible();
  await bench.getByRole('button', { name: 'Agregar una serie' }).click();
  await expect(bench.locator('.plate')).toHaveCount(4);

  await page.getByRole('link', { name: 'Volver a rutinas' }).click();
  await expect(rows(page).nth(1)).toContainText('2. Rutina Empuje');
  await page.getByRole('link', { name: 'Nueva sesión' }).click();
  await expect(page.locator('.ex-sum').first()).toHaveText('4 series · 40 kg × 10');
});

test('Quitar has Deshacer, and Agregar ejercicio can create an exercise', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#rutinas/rutina-b');
  await page.locator('.sort-row').filter({ hasText: 'Plancha' }).getByRole('button', { name: 'Quitar', exact: true }).click();
  await expect(page.locator('.sort-row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.locator('.sort-row .t')).toHaveText(['Sentadilla', 'Dominadas', 'Plancha']);

  await page.getByRole('button', { name: 'Agregar ejercicio' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Buscar por nombre').fill('Vuelos laterales');
  await expect(dialog.locator('.item')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Crear «Vuelos laterales»' }).click();
  await expect(dialog.getByRole('heading')).toHaveText('Crear ejercicio');
  await expect(dialog.getByLabel('Nombre')).toHaveValue('Vuelos laterales');
  await expect(dialog.getByLabel('Salto de peso (kg)')).toHaveValue('2,5');
  await dialog.getByLabel('Tipo').selectOption('time');
  await expect(dialog.getByLabel('Salto de tiempo (s)')).toHaveValue('5');
  await dialog.getByLabel('Tipo').selectOption('kg');
  await expect(dialog.getByLabel('Cómo anotás el peso')).toContainText('Las dos mancuernas sumadas');
  await dialog.getByLabel('Cómo anotás el peso').selectOption('total de ambas mancuernas');
  await dialog.getByRole('group', { name: 'Músculos principales' }).getByLabel('Deltoides lateral').check();
  await dialog.getByRole('button', { name: 'Guardar ejercicio' }).click();
  await expect(page.locator('.sort-row .t')).toHaveText(['Sentadilla', 'Dominadas', 'Plancha', 'Vuelos laterales']);
  await expect(page.locator('.sort-row').last()).toContainText('las dos mancuernas sumadas');

  await page.goto('/#musculos');
  await expect(page.locator('#v-musculos')).not.toContainText('Sin trabajo: Deltoides lateral');
});

test('Editar ejercicio renames an own exercise everywhere, keeps its kind and saves the side setting', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#rutinas/rutina-b');
  await page.locator('.sort-row').filter({ hasText: 'Plancha' }).getByRole('button', { name: 'Editar ejercicio' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('combobox', { name: 'Tipo' })).toHaveCount(0);
  await expect(dialog.locator('#f-kind')).toHaveText('Tiempo');
  await expect(dialog.getByLabel('Salto de tiempo (s)')).toHaveValue('5');
  await dialog.getByLabel('Nombre').fill('');
  await dialog.getByRole('button', { name: 'Guardar ejercicio' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Poné un nombre.');
  await dialog.getByLabel('Nombre').fill('Plancha frontal');
  await expect(dialog.getByRole('checkbox', { name: 'Por lado' })).not.toBeChecked();
  await dialog.getByRole('checkbox', { name: 'Por lado' }).check();
  await dialog.getByRole('button', { name: 'Guardar ejercicio' }).click();
  await expect(page.locator('.sort-row .t').nth(2)).toHaveText('Plancha frontal');
  expect((await readTable(page, 'exercises')).find((ex) => ex.id === 'plancha')).toMatchObject({ name: 'Plancha frontal', kind: 'time', perSide: true });
  await page.goto('/#evolucion');
  await page.getByRole('button', { name: 'Todos' }).click();
  await expect(page.locator('#v-evolucion')).toContainText('Plancha frontal');
});

test('a built-in exercise shows its name, kind and muscles as fixed, and saves only the step, the weight note and the side', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#rutinas/rutina-b');
  await page.locator('.sort-row').filter({ hasText: 'Dominadas' }).getByRole('button', { name: 'Editar ejercicio' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Este ejercicio viene con la app');
  await expect(dialog.getByRole('textbox', { name: 'Nombre' })).toHaveCount(0);
  await expect(dialog.getByRole('checkbox')).toHaveCount(1);
  await expect(dialog.getByRole('checkbox', { name: 'Por lado' })).not.toBeChecked();
  await expect(dialog.locator('.field-fact')).toHaveText(['Dominadas', 'Peso corporal',
    'Dorsal ancho, Redondo mayor e infraespinoso', 'Bíceps, Trapecio medio e inferior, romboides, Deltoides posterior, Flexores del antebrazo']);
  await dialog.getByLabel('Salto de repeticiones').fill('2');
  await dialog.getByRole('checkbox', { name: 'Por lado' }).check();
  await dialog.getByRole('button', { name: 'Guardar ejercicio' }).click();
  await expect(page.getByText('Ejercicio guardado')).toBeVisible();
  expect((await readTable(page, 'exercises')).find((ex) => ex.id === 'dominadas')).toMatchObject({ kind: 'bw', step: 2, perSide: true });
});

test('a new routine opens with its name selected, and a routine can be deleted', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#rutinas');
  await page.getByRole('button', { name: 'Nueva rutina' }).click();
  const name = page.getByLabel('Nombre de la rutina');
  await expect(name).toBeFocused();
  await page.keyboard.type('Rutina C');
  await name.press('Tab');
  await expect(name).toHaveValue('Rutina C');

  await page.getByRole('button', { name: 'Borrar rutina' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Borrar rutina' }).click();
  await expect(page).toHaveURL(/#rutinas$/);
  await expect(rows(page)).toHaveText([/^1\. Rutina B/, /^2\. Rutina A/]);
});

test('the last routine cannot be deleted', async ({ page }) => {
  await openWith(page, { ...plan, routines: [plan.routines[0]] });
  await page.goto('/#rutinas/rutina-a');
  await page.getByRole('button', { name: 'Borrar rutina' }).click();
  await expect(toastText(page)).toHaveText('Tiene que quedar al menos una rutina.');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('a body-weight target takes extra weight, and 0 takes it away', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#rutinas/rutina-b');
  const pullUps = page.locator('.sort-row').filter({ hasText: 'Dominadas' });
  await pullUps.getByRole('button', { name: /^Objetivo de la serie 1: peso corporal × 6/ }).click();
  await page.getByLabel(/^Peso extra/).fill('5');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  const withExtra = pullUps.getByRole('button', { name: /^Objetivo de la serie 1: peso corporal más 5 kg × 6/ });
  await expect(withExtra).toBeVisible();
  await expect(withExtra).toContainText('+5');

  await withExtra.click();
  await page.getByLabel(/^Peso extra/).fill('0');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(pullUps.getByRole('button', { name: /^Objetivo de la serie 1: peso corporal × 6/ })).toBeVisible();
  const saved = (await readTable(page, 'routines')).find((r) => r.id === 'rutina-b');
  expect(saved.items.find((it) => it.exercise === 'dominadas').sets[0]).toEqual({ kg: null, reps: 6 });
});

test('the Exercises view finds any exercise, and its sheet shows the muscles and the steps but no weight', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#rutinas');
  await page.getByRole('button', { name: 'Ejercicios', exact: true }).click();
  await page.getByLabel('Buscar por nombre').fill('remo sentado');
  await page.locator('#v-rutinas .item').filter({ hasText: 'Remo sentado en polea' }).click();
  const sheet = page.getByRole('dialog', { name: 'Remo sentado en polea' });
  await expect(sheet.getByRole('img', { name: /^Mapa del cuerpo/ })).toHaveCount(2);
  await expect(sheet.locator('.info-line').first()).toHaveText('Músculos principales: Dorsal ancho, Trapecio medio e inferior, romboides');
  await expect(sheet.locator('.steps li')).toHaveCount(4);
  await expect(sheet.locator('.steps li').first()).toHaveText(/^Sentate con los pies en los apoyos/);
  await expect(sheet).not.toContainText(/\d+ kg/);
  await sheet.getByRole('button', { name: 'Cerrar' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByLabel('Buscar por nombre')).toHaveValue('remo sentado');

  await page.getByLabel('Buscar por nombre').fill('press de banca');
  await page.locator('#v-rutinas .item').filter({ has: page.locator('.t', { hasText: /^Press de banca$/ }) }).click();
  await expect(page.getByRole('dialog')).toContainText('Este ejercicio lo creaste vos');
  await page.getByRole('dialog').getByRole('button', { name: 'Editar ejercicio' }).click();
  await expect(page.getByRole('dialog').getByRole('textbox', { name: 'Nombre' })).toHaveValue('Press de banca');
});

test('in the routine editor, a tap on an exercise name opens its sheet', async ({ page }) => {
  await openWith(page, plan);
  await page.goto('/#rutinas/rutina-b');
  await page.getByRole('button', { name: 'Dominadas', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Dominadas' });
  await expect(sheet.locator('.steps li').first()).toHaveText(/^Colgate de la barra/);
  await expect(sheet.getByRole('button', { name: 'Editar ejercicio' })).toHaveCount(0);
});
