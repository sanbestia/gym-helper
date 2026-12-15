import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { BUILT_INS } from '../../public/js/catalog.js';
import { FEELS, MEANS, num, parseNum } from '../../public/js/format.js';
import { language, LANGUAGES, setLanguage, t } from '../../public/js/i18n.js';
import { measuresFor, PERIODS } from '../../public/js/evolution.js';
import { MUSCLES } from '../../public/js/shared/muscles.js';
import { PROGRESS_BAR_MODES } from '../../public/js/views/ajustes.js';
import en from '../../public/js/lang/en.js';
import esAR from '../../public/js/lang/es-AR.js';

const TABLES = { en, 'es-AR': esAR };
afterEach(() => setLanguage('en'));

test('each language table has the same texts, with the same values', () => {
  expect(Object.keys(TABLES).sort()).toEqual(LANGUAGES.map(([lang]) => lang).sort());
  for (const key of Object.keys(en)) {
    expect(typeof esAR[key], key).toBe(typeof en[key]);
    if (typeof en[key] === 'function') expect(esAR[key].length, key).toBe(en[key].length);
  }
  expect(Object.keys(esAR).sort()).toEqual(Object.keys(en).sort());
});

// Code names a text with a fixed key, t('nueva.finish'), or with a key built from a list,
// t(`muscle.${id}`). The lists come from the code, so a new muscle or mode needs its texts.
const sourceFiles = () => readdirSync('public', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.(js|html)$/.test(entry.name) && !entry.parentPath.includes('vendor') && !entry.parentPath.includes('lang'))
  .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8'));

test('every text that the code asks for exists', () => {
  const fixed = sourceFiles().flatMap((source) => [
    ...[...source.matchAll(/\bt\('([^']+)'/g)].map((m) => m[1]),
    ...[...source.matchAll(/data-t(?:-label)?="([^"]+)"/g)].map((m) => m[1]),
  ]);
  const built = [
    ...['nueva', 'registro', 'evolucion', 'rutinas', 'musculos', 'ajustes'].map((view) => `view.${view}`),
    ...FEELS.map((feel) => `feel.${feel}`),
    ...MEANS.map(([, key]) => `means.${key}`),
    ...['kg', 'bw', 'time', 'cardio'].map((kind) => `kind.${kind}`),
    ...['kg', 'bw', 'time', 'cardio'].map((kind) => `form.step.${kind}`),
    ...MUSCLES.map((m) => `muscle.${m.id}`),
    ...BUILT_INS.map((ex) => `ex.${ex.id}`),
    ...PERIODS.flatMap((p) => [`period.${p.key}`, `periodWords.${p.key}`]),
    ...['kg', 'bw', 'time', 'cardio'].flatMap((kind) => measuresFor(kind).map((m) => `measure.${m.key}`)),
    ...PROGRESS_BAR_MODES.map((mode) => `aj.progress.${mode}`),
    ...['all', 'routine', 'week', 'front', 'back'].map((key) => `mus.${key}`),
  ];
  expect(fixed.length).toBeGreaterThan(100);
  const missing = [...fixed, ...built].filter((key) => !(key in en));
  expect(missing).toEqual([]);
});

test('English is the default language, and an unknown language falls back to it', async () => {
  expect(language()).toBe('en');
  await setLanguage('fr');
  expect(language()).toBe('en');
  expect(t('view.nueva')).toBe('New session');
});

test('a number uses the decimal mark of the language, and either mark reads back', async () => {
  expect(num(42.5)).toBe('42.5');
  await setLanguage('es-AR');
  expect(num(42.5)).toBe('42,5');
  expect(parseNum('42,5')).toBe(42.5);
  expect(parseNum('42.5')).toBe(42.5);
});
