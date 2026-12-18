// While devices run different versions, an older app must keep the fields that a newer one
// saved (docs/design/sync.md, "Versions side by side"): an edit here would otherwise remove
// them on every device at the next sync.
import { expect, openWith, readTable, test } from './helpers.js';
import { plan } from './plan.js';

const NEWER = 'from a newer version';
const withNewer = (record) => ({ ...record, newerField: NEWER });
const data = {
  ...plan,
  exercises: plan.exercises.map((ex) => (ex.id === 'plancha' ? withNewer(ex) : ex)),
  routines: plan.routines.map((r) => (r.id !== 'rutina-a' ? r
    : withNewer({ ...r, items: r.items.map((it, i) => (i === 0 ? withNewer({ ...it, sets: it.sets.map(withNewer) }) : it)) }))),
  sessions: plan.sessions.map((s) => (s.routineId !== 'rutina-a' ? s
    : withNewer({ ...s, items: s.items.map((it) => withNewer({ ...it, sets: it.sets.map(withNewer) })) }))),
};
const find = async (page, table, id) => (await readTable(page, table)).find((r) => r.id === id);

test('correcting a logged set keeps the fields of a newer version', async ({ page }) => {
  await openWith(page, data);
  await page.goto('/#registro');
  await page.getByRole('link', { name: /Rutina A/ }).click();
  await page.getByRole('button', { name: '40 kg × 9' }).click();
  const dialog = page.getByRole('dialog', { name: 'Corregir serie' });
  await dialog.getByLabel('Repeticiones').fill('10');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('button', { name: '40 kg × 10' })).toHaveCount(2);
  const session = (await readTable(page, 'sessions')).find((s) => s.routineId === 'rutina-a');
  expect(session.newerField).toBe(NEWER);
  expect(session.items[0].newerField).toBe(NEWER);
  expect(session.items[0].sets).toEqual([{ kg: 40, reps: 10, newerField: NEWER }, { kg: 40, reps: 10, newerField: NEWER }]);
});

test('changing a routine target keeps the fields of a newer version', async ({ page }) => {
  await openWith(page, data);
  await page.goto('/#rutinas/rutina-a');
  const bench = page.locator('.sort-row').filter({ hasText: 'Press de banca' });
  await bench.getByRole('button', { name: /^Objetivo de la serie 3: 37,5 kg × 10/ }).click();
  await page.getByLabel(/^Peso/).fill('40');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(bench.getByRole('button', { name: /^Objetivo de la serie 3: 40 kg × 10/ })).toBeVisible();
  const routine = await find(page, 'routines', 'rutina-a');
  expect(routine.newerField).toBe(NEWER);
  expect(routine.items[0].newerField).toBe(NEWER);
  expect(routine.items[0].sets[2]).toEqual({ kg: 40, reps: 10, newerField: NEWER });
});

test('editing an exercise keeps the fields of a newer version', async ({ page }) => {
  await openWith(page, data);
  await page.goto('/#rutinas/rutina-b');
  await page.locator('.sort-row').filter({ hasText: 'Plancha' }).getByRole('button', { name: 'Editar ejercicio' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre').fill('Plancha frontal');
  await dialog.getByRole('button', { name: 'Guardar ejercicio' }).click();
  await expect(page.locator('.sort-row .t').nth(2)).toHaveText('Plancha frontal');
  const exercise = await find(page, 'exercises', 'plancha');
  expect(exercise.name).toBe('Plancha frontal');
  expect(exercise.newerField).toBe(NEWER);
});

test('marking a set keeps the fields of a newer version in the session in progress', async ({ page }) => {
  await openWith(page, data);
  const firstSet = page.getByRole('button', { name: /^Serie 1:/ });
  await firstSet.click();
  await expect(firstSet).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(async (newer) => {
    const db = await new Promise((resolve) => { const req = indexedDB.open('gym-helper'); req.onsuccess = () => resolve(req.result); });
    const tx = db.transaction('drafts', 'readwrite');
    const store = tx.objectStore('drafts');
    const draft = await new Promise((resolve) => { const req = store.get('current'); req.onsuccess = () => resolve(req.result); });
    draft.newerField = newer;
    draft.items[0].newerField = newer;
    draft.items[0].sets[1].newerField = newer;
    store.put(draft);
    await new Promise((resolve) => { tx.oncomplete = resolve; });
    db.close();
  }, NEWER);
  await page.reload();
  const secondSet = page.getByRole('button', { name: /^Serie 2:/ });
  await secondSet.click();
  await expect(secondSet).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await find(page, 'drafts', 'current')).items[0].done[1]).toBe(true);
  const draft = await find(page, 'drafts', 'current');
  expect(draft.newerField).toBe(NEWER);
  expect(draft.items[0].newerField).toBe(NEWER);
  expect(draft.items[0].sets[1].newerField).toBe(NEWER);
});
