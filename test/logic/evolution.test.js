import { beforeAll, expect, test } from 'vitest';
import { breaks, changeWords, exercisePoints, inPeriod, measuresFor, PERIODS, yAxis } from '../../public/js/evolution.js';
import { setLanguage } from '../../public/js/i18n.js';

// The texts below are the Spanish ones.
beforeAll(() => setLanguage('es-AR'));
import { session } from './sample-plan.js';

const bench = (date, sets, extra = {}) => session('rutina-a', date, undefined, { routineName: 'Rutina A', ...extra, items: [{ exercise: 'press-banca', sets }] });
const kg = (...pairs) => pairs.map(([k, reps]) => ({ kg: k, reps }));

test('points are the work sets of each live session, oldest first', () => {
  const points = exercisePoints('press-banca', [
    bench('2026-12-01', kg([42.5, 8])),
    bench('2026-10-01', kg([40, 10], [40, 10])),
    bench('2026-11-01', kg([99, 1]), { deleted: true }),
    session('rutina-b', '2026-11-15', undefined, { items: [{ exercise: 'sentadilla', sets: kg([60, 8]) }] }),
  ]);
  expect(points.map((p) => p.date)).toEqual(['2026-10-01', '2026-12-01']);
  const [top, volume] = measuresFor('kg');
  expect(points.map((p) => top.of(p.sets))).toEqual([40, 42.5]);
  expect(volume.of(points[0].sets)).toBe(800);
});

test('cardio measures only its work sets', () => {
  const run = session('rutina-a', '2026-12-01', undefined, { items: [{ exercise: 'intervalos', sets: [
    { part: 'warmup', kmh: 8, min: 5 }, { part: 'work', kmh: 12, min: 2 }, { part: 'work', kmh: 12.5, min: 2 }] }] });
  const [point] = exercisePoints('intervalos', [run]);
  const [speed, minutes] = measuresFor('cardio');
  expect([speed.of(point.sets), minutes.of(point.sets)]).toEqual([12.5, 4]);
});

test('the period counts back from today, and Todo keeps every point', () => {
  const points = [{ date: '2025-12-01' }, { date: '2026-09-11' }, { date: '2026-12-10' }];
  expect(inPeriod(points, PERIODS[0], '2026-12-12').map((p) => p.date)).toEqual(['2026-09-11', '2026-12-10']);
  expect(inPeriod(points, PERIODS[2], '2026-12-12')).toHaveLength(3);
});

test('the change says up, down or the same', () => {
  const format = (n) => String(n).replace('.', ',');
  expect(changeWords(40, 50, 'kg', 'en 3 meses', format)).toBe('▲ +10 kg en 3 meses');
  expect(changeWords(50, 47.5, 'kg', '', format)).toBe('▼ −2,5 kg');
  expect(changeWords(50, 50, 'kg', 'en 1 año', format)).toBe('igual en 1 año');
});

test('the y axis does not start at zero, and leaves room under the lowest point', () => {
  expect(yAxis([40, 42.5, 50])).toEqual({ min: 37.5, max: 52.5, ticks: [37.5, 40, 42.5, 45, 47.5, 50, 52.5] });
  const flat = yAxis([60, 60]);
  expect(flat.min).toBeLessThan(60);
  expect(flat.max).toBeGreaterThan(60);
  expect(yAxis([1, 4]).min).toBe(0);   // one step under 1 is 0, never below
});

test('a gap over 3 weeks is a break', () => {
  expect(breaks([{ date: '2026-10-01' }, { date: '2026-10-20' }, { date: '2026-11-20' }])).toEqual([[1, 2]]);
});
