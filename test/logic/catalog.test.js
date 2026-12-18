import { afterEach, expect, test } from 'vitest';
import { BUILT_INS, builtInRecord, DEFAULT_STEP, isBuiltIn, loadAllNames, PER_SIDE, resolveExercises, searchNames } from '../../public/js/catalog.js';
import howToEn from '../../public/js/how-to/en.js';
import howToEs from '../../public/js/how-to/es-AR.js';
import { LANGUAGES, setLanguage } from '../../public/js/i18n.js';
import { MUSCLES } from '../../public/js/shared/muscles.js';

afterEach(() => setLanguage('en'));
const MUSCLE_IDS = new Set(MUSCLES.map((m) => m.id));
const byId = (list, id) => list.find((ex) => ex.id === id);

test('each built-in has a unique id, a kind and known muscles, with at least one main muscle', () => {
  expect(new Set(BUILT_INS.map((ex) => ex.id)).size).toBe(BUILT_INS.length);
  for (const ex of BUILT_INS) {
    expect(Object.keys(DEFAULT_STEP), ex.id).toContain(ex.kind);
    expect(ex.muscles.p.length, ex.id).toBeGreaterThan(0);
    expect([...ex.muscles.p, ...ex.muscles.s].filter((m) => !MUSCLE_IDS.has(m)), ex.id).toEqual([]);
    expect(ex.muscles.s.filter((m) => ex.muscles.p.includes(m)), ex.id).toEqual([]);
    // The user's own exercises get ids that start with u- (exercise-picker.js), so they never meet a built-in.
    expect(ex.id.startsWith('u-'), ex.id).toBe(false);
  }
});

test('a built-in takes its name, kind and muscles from the catalog, and the step and weight note from the user', () => {
  const stored = { id: 'dominadas', name: 'Dominadas viejas', kind: 'bw', step: 2, means: '', muscles: { p: ['abs'], s: [] }, sheetNames: ['Dominadas'], deleted: false };
  const pullUp = byId(resolveExercises([stored]), 'dominadas');
  expect(pullUp).toMatchObject({ name: 'Pull-up', kind: 'bw', step: 2, means: '', sheetNames: ['Dominadas'], builtIn: true });
  expect(pullUp.muscles).toEqual(byId(BUILT_INS, 'dominadas').muscles);
  expect(searchNames(pullUp)).toEqual(['Pull-up', 'Dominadas', 'Dominadas viejas']);
});

test('a built-in that the user never saved has the catalog defaults, and its name follows the language', async () => {
  await setLanguage('es-AR');
  expect(byId(resolveExercises([]), 'curl-martillo-con-mancuernas')).toMatchObject({
    name: 'Curl martillo con mancuernas', step: 2.5, means: 'total de ambas mancuernas', sheetNames: [], deleted: false, builtIn: true,
  });
});

test('the user\'s own exercises stay as they are, after every built-in', () => {
  const own = { id: 'u-vuelos', name: 'Vuelos', kind: 'kg', step: 1, means: '', muscles: { p: ['lateral_delts'], s: [] }, sheetNames: [], deleted: false };
  const list = resolveExercises([own]);
  expect(list.at(-1)).toEqual({ ...own, otherNames: [], builtIn: false });
  expect(isBuiltIn('u-vuelos')).toBe(false);
});

// Saving a built-in writes a record, and reading it back gives the same exercise: a second save changes nothing.
test('a saved step, weight note and side setting of a built-in read back the same', () => {
  const entry = byId(resolveExercises([]), 'remo-sentado-en-polea');
  const record = builtInRecord(null, entry, { step: 5, means: 'pila / 2 (polea móvil)', perSide: true });
  expect(record).toEqual({ id: 'remo-sentado-en-polea', kind: 'kg', sheetNames: [], deleted: false, step: 5, means: 'pila / 2 (polea móvil)', perSide: true });
  const again = byId(resolveExercises([record]), 'remo-sentado-en-polea');
  expect(builtInRecord(record, again, { step: again.step, means: again.means, perSide: again.perSide })).toEqual(record);
});

test('the one-sided built-ins are done on each side unless the user turned it off; other exercises are not', () => {
  expect([...PER_SIDE].filter((id) => !isBuiltIn(id))).toEqual([]);
  const list = resolveExercises([
    { id: 'plancha-lateral-por-lado', step: 5, means: 'peso corporal', sheetNames: [], deleted: false },
    { id: 'pallof-press-en-polea-por-lado', step: 2.5, means: '', perSide: false, sheetNames: [], deleted: false },
    { id: 'u-vuelos', name: 'Vuelos', kind: 'kg', step: 1, means: '', muscles: { p: ['lateral_delts'], s: [] }, sheetNames: [], deleted: false },
  ]);
  expect(byId(list, 'plancha-lateral-por-lado').perSide).toBe(true);
  expect(byId(list, 'remo-con-mancuerna-a-una-mano').perSide).toBe(true);
  expect(byId(list, 'pallof-press-en-polea-por-lado').perSide).toBe(false);
  expect(byId(list, 'elevaciones-laterales-en-polea').perSide).toBe(false);
  expect(byId(list, 'u-vuelos').perSide).toBeFalsy();
});

test('after the names load, a search finds a built-in by its name in another language', async () => {
  const pullUp = byId(resolveExercises([]), 'dominadas');
  await loadAllNames();
  expect(searchNames(pullUp)).toEqual(['Pull-up', 'Dominadas']);
  expect(searchNames(byId(resolveExercises([{ id: 'u-vuelos', name: 'Vuelos', kind: 'kg', muscles: { p: [], s: [] }, sheetNames: [] }]), 'u-vuelos'))).toEqual(['Vuelos']);
});

test('each built-in has how-to steps in every language, and no steps belong to another id', () => {
  const tables = { en: howToEn, 'es-AR': howToEs };
  expect(Object.keys(tables).sort()).toEqual(LANGUAGES.map(([lang]) => lang).sort());
  const ids = BUILT_INS.map((ex) => ex.id).sort();
  for (const [lang, table] of Object.entries(tables)) {
    expect(Object.keys(table).sort(), lang).toEqual(ids);
    for (const id of ids) expect(table[id].length > 0 && table[id].every((step) => step.trim().length > 0), `${lang} ${id}`).toBe(true);
  }
});
