import { expect, finishEarly, hold, openWith, readTable, SPANISH, test } from './helpers.js';
import { plan } from './plan.js';
import { session } from '../logic/sample-plan.js';


const exercise = (page, name) => page.locator('.ex').filter({ has: page.getByRole('button', { name, exact: false }) });
const plate = (page, label) => page.getByRole('button', { name: new RegExp(`^${label}:`) });
const storedDraft = async (page) => (await readTable(page, 'drafts')).find((r) => r.id === 'current');

test('with no routines it says where they come from', async ({ page }) => {
  const response = await page.goto('/');
  expect(response.headers()['content-security-policy']).toContain("require-trusted-types-for 'script'");
  await expect(page.getByText('You have no routines yet')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to Routines' })).toBeVisible();
});

test('starts the next routine in the rotation, with the first exercise open', async ({ page }) => {
  await openWith(page, plan);
  await expect(page.locator('.day-name')).toHaveText('Rutina A');
  await expect(page.getByText('Siguiente en la rotación · 2 de 2')).toBeVisible();
  await expect(page.getByText(/Última vez: mar 8 dic/)).toBeVisible();
  await expect(page.getByText('La última vez (mar 8 dic): 40 × 10 · 40 × 9')).toBeVisible();
  await expect(page.getByText('Peso: solo los discos (sin barra ni carro)')).toBeVisible();
  await expect(plate(page, 'Serie 1')).toContainText('Tocá al terminar');
});

test('an exercise done on each side has a tag next to its name and a line on each set', async ({ page }) => {
  const sided = { ...plan, exercises: plan.exercises.map((ex) => (ex.id === 'remo-mancuernas' ? { ...ex, perSide: true } : ex)) };
  await openWith(page, sided);
  await expect(exercise(page, 'Press de banca').locator('.side-tag')).toHaveCount(0);
  await expect(plate(page, 'Serie 1')).not.toContainText('por lado');
  const row = exercise(page, 'Remo con mancuernas');
  await expect(row.locator('.side-tag')).toHaveText('por lado');
  await row.locator('.ex-head').click();
  await expect(plate(page, 'Serie 1')).toHaveAccessibleName('Serie 1: 24 kg × 12, por lado');
  await expect(plate(page, 'Serie 2')).toContainText('por lado');
});

test('a timed set shows minutes and seconds, and its editor has a box for each', async ({ page }) => {
  const timed = { ...plan, routines: plan.routines.map((r) => (r.id !== 'rutina-a' ? r : { ...r, items: [...r.items, { exercise: 'plancha', sets: [{ seconds: 45, kg: null }] }] })) };
  await openWith(page, timed);
  await exercise(page, 'Plancha').locator('.ex-head').click();
  await expect(plate(page, 'Serie 1')).toHaveAccessibleName('Serie 1: 45 segundos');
  await expect(plate(page, 'Serie 1')).toContainText('0:45');
  await hold(page, plate(page, 'Serie 1'));
  const dialog = page.getByRole('dialog', { name: 'Serie 1: lo que hiciste' });
  await expect(dialog.getByRole('group', { name: 'Tiempo' })).toBeVisible();
  await expect(dialog.getByLabel('Segundos')).toHaveValue('45');
  await dialog.getByLabel('Minutos').fill('3');
  await dialog.getByLabel('Segundos').fill('');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(plate(page, 'Serie 1')).toHaveAccessibleName('Serie 1: 3 minutos');
  await expect(plate(page, 'Serie 1')).toContainText('3:00');
  const item = (await storedDraft(page)).items.find((it) => it.exercise === 'plancha');
  expect(item.sets[0].seconds).toBe(180);
});

test('a device of the first version keeps its session in progress when the app updates', async ({ page }) => {
  // The first version kept the session in meta. This builds that store before the app opens it.
  await page.goto('/manifest.webmanifest');
  await page.evaluate(async (records) => {
    const today = new Date().toLocaleDateString('sv');
    const db = await new Promise((resolve) => {
      const req = indexedDB.open('gym-helper', 1);
      req.onupgradeneeded = () => {
        for (const table of ['exercises', 'routines', 'sessions', 'settings']) req.result.createObjectStore(table, { keyPath: 'id' });
        req.result.createObjectStore('meta');
      };
      req.onsuccess = () => resolve(req.result);
    });
    const tx = db.transaction(['exercises', 'routines', 'sessions', 'settings', 'meta'], 'readwrite');
    for (const [table, list] of Object.entries(records)) for (const r of list) tx.objectStore(table).put(r);
    const routine = records.routines.find((r) => r.id === 'rutina-a');
    const items = routine.items.map((it) => (it.cardio ? { ...it, feel: null, done: {} } : { ...it, feel: null, done: it.sets.map((_, i) => i === 0) }));
    tx.objectStore('meta').put({ routineId: routine.id, routineUpdatedAt: routine.updatedAt, day: today, open: 0, items }, 'draft');
    await new Promise((resolve) => { tx.oncomplete = resolve; });
    db.close();
  }, { ...plan, settings: [SPANISH] });
  await page.goto('/');
  await expect(plate(page, 'Serie 1')).toHaveAttribute('aria-pressed', 'true');
  // It stays on this device until the next tap: an older copy never replaces another device's session.
  expect((await storedDraft(page)).updatedAt).toBe(new Date(0).toISOString());
  expect((await readTable(page, 'meta')).some((value) => value?.routineId)).toBe(false);
});

test('a tap marks a set and a second tap unmarks it, and the marks survive a reload', async ({ page }) => {
  await openWith(page, plan);
  await plate(page, 'Serie 1').click();
  await expect(plate(page, 'Serie 1')).toHaveAttribute('aria-pressed', 'true');
  await expect(plate(page, 'Serie 2')).toContainText('Tocá al terminar');
  await plate(page, 'Serie 2').click();
  await plate(page, 'Serie 2').click();
  await expect(plate(page, 'Serie 2')).toHaveAttribute('aria-pressed', 'false');
  // The marks are saved in the background; reload only after the last one is on the device.
  const savedMarks = async () => (await storedDraft(page))?.items[0].done;
  await expect.poll(savedMarks).toEqual([true, false, false]);
  await page.reload();
  await expect(plate(page, 'Serie 1')).toHaveAttribute('aria-pressed', 'true');
  await expect(exercise(page, 'Press de banca').locator('.ex-sum')).toHaveText('1/3 hechas');
});

// A short window, so that the page always scrolls past the top of the session.
const scrollToBottom = (page) => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

test('the progress bar counts the sets of the session and stays in view at the bottom while you scroll', { tag: '@both-sizes' }, async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize().width, height: 500 });
  await openWith(page, plan);
  await expect(page.getByRole('progressbar', { name: '0 de 8 series' })).toBeInViewport();
  await expect(page.getByText('0 de 3 ejercicios')).toBeVisible();
  await plate(page, 'Serie 1').click();
  const bar = page.getByRole('progressbar', { name: '1 de 8 series' });
  await expect(bar).toHaveAttribute('aria-valuenow', '1');
  const box = await bar.boundingBox();
  expect(box.y).toBeGreaterThan(250);
  await scrollToBottom(page);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  await expect(bar).toBeInViewport();
});

test('a session with sets left asks before it finishes, and lists what goes to the log', async ({ page }) => {
  await openWith(page, plan);
  await plate(page, 'Serie 1').click();
  await exercise(page, 'Remo con mancuernas').getByRole('button', { name: 'Remo con mancuernas' }).click();
  for (const k of [1, 2]) await plate(page, `Serie ${k}`).click();
  await page.getByRole('button', { name: 'Terminar sesión' }).click();
  const dialog = page.getByRole('dialog', { name: '¿Terminar la sesión antes?' });
  const group = (title) => dialog.getByRole('heading', { name: title }).locator('+ ul').getByRole('listitem');
  await expect(group('Hechos')).toHaveText(['Remo con mancuernas✓ 2/2']);
  await expect(group('En curso')).toHaveText(['Press de banca1/3 hechas']);
  await expect(group('Sin empezar: no se guardan')).toHaveText(['Intervalos3 series']);

  await dialog.getByRole('button', { name: 'Seguir entrenando' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.day-name')).toHaveText('Rutina A');
  await finishEarly(page);
  await expect(page.getByText('Sesión guardada.')).toBeVisible();
  const saved = (await readTable(page, 'sessions')).filter((s) => s.routineId === 'rutina-a' && s.date !== '2026-12-08');
  expect(saved[0].items.map((it) => [it.exercise, it.sets.length])).toEqual([['press-banca', 1], ['remo-mancuernas', 2]]);
});

test('with every set done the bar says the session is complete, and finishing still asks once', async ({ page }) => {
  await openWith(page, plan);
  const marks = { 'Press de banca': ['Serie 1', 'Serie 2', 'Serie 3'], 'Remo con mancuernas': ['Serie 1', 'Serie 2'], Intervalos: ['Calentamiento', 'Serie 1', 'Serie 2'] };
  for (const [name, plates] of Object.entries(marks)) {
    const head = exercise(page, name).getByRole('button', { name });
    if (await head.getAttribute('aria-expanded') !== 'true') await head.click();
    for (const label of plates) await plate(page, label).click();
    await expect(exercise(page, name)).toHaveClass(/\bdone\b/);
  }
  await expect(page.getByRole('progressbar', { name: '8 de 8 series' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Nueva sesión' }).getByText('Sesión completa', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Terminar sesión' }).click();
  const dialog = page.getByRole('dialog', { name: '¿Terminar la sesión?' });
  await expect(dialog.getByRole('heading', { name: 'Hechos' }).locator('+ ul').getByRole('listitem')).toHaveCount(3);
  await dialog.getByRole('button', { name: 'Seguir entrenando' }).click();
  await expect(page.getByText('Sesión guardada.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Terminar sesión' }).click();
  await dialog.getByRole('button', { name: 'Terminar', exact: true }).click();
  await expect(page.getByText('Sesión guardada.')).toBeVisible();
});

test('a new screen opens at its top, not at the place where the last one was scrolled', { tag: '@both-sizes' }, async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize().width, height: 500 });
  // Enough past sessions for a long Registro, older than the two of the plan.
  const older = Array.from({ length: 20 }, (_, k) => {
    const date = `2026-11-${String(k + 1).padStart(2, '0')}`;
    return session('rutina-b', date, undefined, { routineName: 'Rutina B', items: [{ exercise: 'sentadilla', name: 'Sentadilla', feel: 'facil', sets: [{ kg: 60, reps: 8 }] }] });
  });
  await openWith(page, { ...plan, sessions: [...older, ...plan.sessions] });
  await expect(page.locator('#title')).toHaveText('Nueva sesión');
  const scrollY = () => page.evaluate(() => window.scrollY);
  for (const [from, to] of [['Nueva sesión', 'Registro'], ['Registro', 'Nueva sesión']]) {
    await expect(page.locator('#title')).toHaveText(from);
    // Registro loads the first time it opens, so the page grows after its title shows.
    await expect.poll(async () => { await scrollToBottom(page); return scrollY(); }).toBeGreaterThan(300);
    await page.getByRole('link', { name: to }).click();
    await expect(page.locator('#title')).toHaveText(to);
    expect(await scrollY()).toBe(0);
  }
});

test('Ajustes lets the progress bar scroll away, or hides it', { tag: '@both-sizes' }, async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize().width, height: 500 });
  await openWith(page, plan);
  await page.goto('/#ajustes');
  await page.getByRole('radio', { name: 'Solo al principio de la sesión' }).check();
  await page.goto('/#nueva');
  const bar = page.getByRole('progressbar', { name: '0 de 8 series' });
  await expect(bar).toBeInViewport();
  await scrollToBottom(page);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  await expect(bar).not.toBeInViewport();

  await page.goto('/#ajustes');
  await page.getByRole('radio', { name: 'No mostrar' }).check();
  await expect.poll(async () => (await readTable(page, 'settings')).find((s) => s.id === 'progress-bar')?.mode).toBe('off');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'No mostrar' })).toBeChecked();
  await page.goto('/#nueva');
  await expect(page.locator('.day-name')).toHaveText('Rutina A');
  await expect(page.getByRole('progressbar')).toHaveCount(0);
});

test('holding a plate edits its numbers without marking it, and a bad number keeps the dialog open', async ({ page }) => {
  await openWith(page, plan);
  await hold(page, plate(page, 'Serie 1'));
  const dialog = page.getByRole('dialog', { name: 'Serie 1: lo que hiciste' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(/Peso/).fill('abc');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByRole('alert')).toContainText('tiene que ser un número');
  await dialog.getByLabel(/Peso/).fill('42,5');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog).toBeHidden();
  await expect(plate(page, 'Serie 1')).toHaveAccessibleName('Serie 1: 42,5 kg × 10');
  await expect(plate(page, 'Serie 1')).toHaveAttribute('aria-pressed', 'false');
  await expect(plate(page, 'Serie 1')).toContainText('Tocá al terminar');
});

test('an edited set keeps its numbers after a reload and after an edit of the routine', async ({ page }) => {
  await openWith(page, plan);
  await plate(page, 'Serie 2').click({ button: 'right' });
  const dialog = page.getByRole('dialog', { name: 'Serie 2: lo que hiciste' });
  await dialog.getByLabel(/Peso/).fill('42,5');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(async () => (await storedDraft(page))?.items[0].sets[1].kg).toBe(42.5);
  await page.reload();
  await expect(plate(page, 'Serie 2')).toHaveAccessibleName('Serie 2: 42,5 kg × 10');
  await page.getByRole('link', { name: 'Rutinas' }).click();
  await page.getByRole('link', { name: /Rutina A/ }).click();
  await page.locator('.sort-row').filter({ hasText: 'Press de banca' }).getByRole('button', { name: 'Agregar una serie' }).click();
  await page.getByRole('link', { name: 'Nueva sesión' }).click();
  await expect(plate(page, 'Serie 2')).toHaveAccessibleName('Serie 2: 42,5 kg × 10');
  await expect(plate(page, 'Serie 2')).toHaveAttribute('aria-pressed', 'false');
});

test('a right click on the computer opens the editor at once, and Escape closes it', { tag: '@both-sizes' }, async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone has no right click');
  await openWith(page, plan);
  await plate(page, 'Serie 2').click({ button: 'right' });
  const dialog = page.getByRole('dialog', { name: 'Serie 2: lo que hiciste' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(plate(page, 'Serie 2')).toHaveAttribute('aria-pressed', 'false');
});

test('the survey shows the next target, and a finished exercise opens the next one', async ({ page }) => {
  await openWith(page, plan);
  for (const k of [1, 2, 3]) await plate(page, `Serie ${k}`).click();
  await page.getByRole('button', { name: 'Fácil' }).click();
  await expect(exercise(page, 'Press de banca').locator('.ex-sum')).toHaveText('✓ 3/3 · Fácil');
  await expect(exercise(page, 'Remo con mancuernas').getByRole('button', { name: 'Remo con mancuernas' })).toHaveAttribute('aria-expanded', 'true');
  await exercise(page, 'Press de banca').getByRole('button', { name: 'Press de banca' }).click();
  await expect(page.getByText('La próxima vez: serie 3 a 40 kg.')).toBeVisible();
});

test('removing an exercise has Deshacer', async ({ page }) => {
  await openWith(page, plan);
  await page.getByRole('button', { name: 'Quitar de esta sesión' }).click();
  await expect(page.locator('.ex')).toHaveCount(2);
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.locator('.ex')).toHaveCount(3);
  await expect(page.locator('.ex-title').first()).toHaveText('Press de banca');
});

test('finishing saves the session, offers the shape and reps changes, and moves the routine forward', async ({ page }) => {
  await openWith(page, plan);
  await page.getByRole('button', { name: 'Agregar una serie' }).click();
  await plate(page, 'Serie 2').click({ button: 'right' });
  const numbers = page.getByRole('dialog', { name: 'Serie 2: lo que hiciste' });
  await numbers.getByLabel('Repeticiones').fill('8');
  await numbers.getByRole('button', { name: 'Guardar' }).click();
  for (const k of [1, 2, 3, 4]) await plate(page, `Serie ${k}`).click();
  await page.getByRole('button', { name: 'Fácil' }).click();
  await finishEarly(page);
  const dialog = page.getByRole('dialog', { name: '¿Actualizar la rutina Rutina A?' });
  await expect(dialog.getByLabel('Press de banca: de 3 a 4 series')).toBeChecked();
  // Unticked, the routine keeps its reps, also for the set that was done with 8.
  await dialog.getByLabel('Press de banca: repeticiones de 10, 10, 10 a 10, 8, 10').uncheck();
  await dialog.getByRole('button', { name: 'Actualizar rutina' }).click();
  await expect(page.getByText('Sesión guardada y rutina Rutina A actualizada.')).toBeVisible();
  await expect(page.locator('.day-name')).toHaveText('Rutina B');

  const routine = (await readTable(page, 'routines')).find((r) => r.id === 'rutina-a');
  expect(routine.items[0].sets.map((s) => s.kg)).toEqual([40, 40, 40, 37.5]);
  expect(routine.items[0].sets.map((s) => s.reps)).toEqual([10, 10, 10, 10]);
  expect(routine.items[0].reason).toEqual({ feel: 'facil', change: { set: 2, deltaKg: 2.5 } });
  const saved = (await readTable(page, 'sessions')).filter((s) => s.routineId === 'rutina-a' && s.date !== '2026-12-08');
  expect(saved).toHaveLength(1);
  expect(saved[0].items).toEqual([{ exercise: 'press-banca', name: 'Press de banca', feel: 'facil',
    sets: [{ kg: 40, reps: 10 }, { kg: 40, reps: 8 }, { kg: 37.5, reps: 10 }, { kg: 37.5, reps: 10 }] }]);
});

test('an edit of the routine reaches the session until a set is marked', async ({ page }) => {
  await openWith(page, plan);
  const addBenchSet = async () => {
    await page.getByRole('link', { name: 'Rutinas' }).click();
    await page.getByRole('link', { name: /Rutina A/ }).click();
    await page.locator('.sort-row').filter({ hasText: 'Press de banca' }).getByRole('button', { name: 'Agregar una serie' }).click();
    await page.getByRole('link', { name: 'Nueva sesión' }).click();
  };
  await expect(page.locator('.ex-title').first()).toHaveText('Press de banca');
  await addBenchSet();
  await expect(plate(page, 'Serie 4')).toBeVisible();
  await plate(page, 'Serie 1').click();
  await addBenchSet();
  await expect(plate(page, 'Serie 1')).toHaveAttribute('aria-pressed', 'true');
  await expect(plate(page, 'Serie 5')).toHaveCount(0);
});

test('changing the routine asks first when sets are marked', async ({ page }) => {
  await openWith(page, plan);
  await plate(page, 'Serie 1').click();
  await page.getByRole('button', { name: 'Cambiar rutina' }).click();
  await page.getByRole('dialog', { name: 'Elegir rutina' }).getByRole('button', { name: /Rutina B/ }).click();
  const sure = page.getByRole('dialog', { name: '¿Cambiar de rutina?' });
  await sure.getByRole('button', { name: 'Cambiar de rutina' }).click();
  await expect(page.locator('.day-name')).toHaveText('Rutina B');
  await expect(page.getByText(/Elegida por vos/)).toBeVisible();
});

test('adding an exercise searches the list and starts from its last sets', async ({ page }) => {
  await openWith(page, plan);
  await page.getByRole('button', { name: 'Agregar ejercicio a esta sesión' }).click();
  const dialog = page.getByRole('dialog', { name: 'Agregar ejercicio' });
  await dialog.getByLabel('Buscar por nombre').fill('senta');
  // Every name that is left has the search in it: the plan's own Sentadilla and the built-in squats.
  const own = dialog.locator('.item').filter({ has: page.locator('.t', { hasText: /^Sentadilla$/ }) });
  await expect(own).toBeVisible();
  const names = await dialog.locator('.item .t').allTextContents();
  expect(names.filter((name) => !name.toLowerCase().includes('senta'))).toEqual([]);
  await own.click();
  await expect(page.locator('.ex-title').last()).toHaveText('Sentadilla');
  await expect(plate(page, 'Serie 1')).toHaveAccessibleName('Serie 1: 60 kg × 8');
});

// Each screen at both sizes: the computer size runs only the tests tagged @both-sizes
// (playwright.config.js), so this one looks at every screen there.
test('no screen has sideways scroll, and every control is at least 44 px', { tag: '@both-sizes' }, async ({ page }) => {
  await openWith(page, plan);
  for (const hash of ['nueva', 'registro', 'evolucion', 'rutinas', 'rutinas/rutina-a', 'musculos', 'ajustes']) {
    await page.goto(`/#${hash}`);
    await expect(page.locator(`#v-${hash.split('/')[0]}`)).toBeVisible();
    await expect(page.locator(`#v-${hash.split('/')[0]} :is(button, a)`).first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, hash).toBe(0);
    const small = await page.locator('main button:visible, .tabs a').evaluateAll((els) =>
      els.map((el) => ({ text: el.textContent.trim().slice(0, 30), ...el.getBoundingClientRect().toJSON() }))
        .filter((r) => r.height < 44 || r.width < 44));
    expect(small, hash).toEqual([]);
  }
});

test('after one visit the app starts with no network', async ({ page, context, pageErrors }) => {
  pageErrors.allow(/ERR_INTERNET_DISCONNECTED/);   // the sync call while offline
  await openWith(page, plan);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.day-name')).toHaveText('Rutina A');
  await context.setOffline(false);
});

// Move the start day of the open session to yesterday, then open the app again.
async function moveSessionToYesterday(page) {
  const yesterday = await page.evaluate(async () => {
    const day = new Date(Date.now() - 86_400_000).toLocaleDateString('sv');
    const db = await new Promise((resolve) => { const req = indexedDB.open('gym-helper'); req.onsuccess = () => resolve(req.result); });
    const store = db.transaction('drafts', 'readwrite').objectStore('drafts');
    await new Promise((resolve) => { store.get('current').onsuccess = (e) => { store.put({ ...e.target.result, day }).onsuccess = resolve; }; });
    db.close();
    return day;
  });
  await page.reload();
  return yesterday;
}

async function leaveOpenSinceYesterday(page) {
  await openWith(page, plan);
  await plate(page, 'Serie 1').click();
  return moveSessionToYesterday(page);
}

test('an edited session with no marks moves to the new day and keeps its numbers', async ({ page }) => {
  await openWith(page, plan);
  await plate(page, 'Serie 2').click({ button: 'right' });
  const dialog = page.getByRole('dialog', { name: 'Serie 2: lo que hiciste' });
  await dialog.getByLabel(/Peso/).fill('42,5');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect.poll(async () => (await storedDraft(page))?.edited).toBe(true);
  await moveSessionToYesterday(page);
  await expect(plate(page, 'Serie 2')).toHaveAccessibleName('Serie 2: 42,5 kg × 10');
  await expect(page.getByText(/sesión sin terminar/)).toHaveCount(0);
  const today = await page.evaluate(() => new Date().toLocaleDateString('sv'));
  await expect.poll(async () => (await storedDraft(page))?.day).toBe(today);
});

test('a session left open since yesterday is saved with its own day', async ({ page }) => {
  const yesterday = await leaveOpenSinceYesterday(page);
  await expect(page.getByText(/^Tenés una sesión sin terminar del /)).toBeVisible();
  await page.getByRole('button', { name: 'Guardarla con esa fecha' }).click();
  await expect(page.getByText('Sesión guardada.')).toBeVisible();
  await expect.poll(async () => (await readTable(page, 'sessions')).some((s) => s.date === yesterday)).toBe(true);
  await expect(page.getByText(/sesión sin terminar/)).toHaveCount(0);
});

test('a session left open since yesterday can be discarded, and the discard undone', async ({ page }) => {
  await leaveOpenSinceYesterday(page);
  await page.getByRole('button', { name: 'Descartarla' }).click();
  await expect(page.getByText(/^Tenés una sesión sin terminar/)).toHaveCount(0);
  await expect(plate(page, 'Serie 1')).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByText(/^Tenés una sesión sin terminar/)).toBeVisible();
  await expect(plate(page, 'Serie 1')).toHaveAttribute('aria-pressed', 'true');
});

test('on a phone, the rotation count stays on the line of the word before it', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'the line breaks only on a narrow screen');
  await openWith(page, plan);
  const lines = await page.locator('.day-head .muted').evaluate((p) => {
    const text = p.firstChild;
    const at = text.data.indexOf('·');
    const range = document.createRange();
    const lineOf = (from, to) => { range.setStart(text, from); range.setEnd(text, to); return Math.round(range.getClientRects()[0].top); };
    const wordBefore = text.data.lastIndexOf(' ', at - 2) + 1;
    return { word: lineOf(wordBefore, at - 1), count: lineOf(at, text.data.length) };
  });
  expect(lines.count).toBe(lines.word);
});

test('on a short screen the progress bar does not stick: it stays at the end of the list', { tag: '@both-sizes' }, async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 360 });
  await openWith(page, plan);
  const bar = page.getByRole('progressbar', { name: '0 de 8 series' });
  await expect(page.locator('.day-name')).toBeInViewport();
  await expect(bar).not.toBeInViewport();
  await scrollToBottom(page);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  await expect(bar).toBeInViewport();
});

test('an open exercise has a button for its sheet', async ({ page }) => {
  await openWith(page, plan);
  await page.getByRole('button', { name: 'Cómo se hace' }).click();
  const sheet = page.getByRole('dialog', { name: 'Press de banca' });
  await expect(sheet.locator('.info-line')).toHaveText(['Músculos principales: Pectorales', 'Músculos secundarios: Deltoides anterior, Tríceps']);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
});
