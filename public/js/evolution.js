// The numbers of Evolución (docs/design/screens.md): one point per session of an exercise,
// the measures of each kind, the period, and the axis steps. No screen code here; the names of
// the periods and measures come from the language tables (`period.<key>`, `measure.<key>`).
import { t } from './i18n.js';

export const BREAK_DAYS = 21;   // a longer gap between sessions is drawn dashed
export const PERIODS = [
  { key: '3m', days: 92 },
  { key: '1a', days: 366 },
  { key: 'todo', days: Infinity },
];
const DAY_MS = 86_400_000;

const sum = (values) => values.reduce((a, b) => a + b, 0);
const max = (values) => Math.max(...values);

// The measures of each kind; the first one is the default.
export function measuresFor(kind) {
  if (kind === 'cardio') return [
    { key: 'maxSpeed', unit: 'km/h', of: (sets) => max(sets.map((s) => s.kmh)) },
    { key: 'workMinutes', unit: 'min', of: (sets) => sum(sets.map((s) => s.min)) }];
  if (kind === 'time') return [{ key: 'bestSet', unit: 'min:s', clock: true, of: (sets) => max(sets.map((s) => s.seconds)) }];
  if (kind === 'bw') return [
    { key: 'totalReps', unit: 'reps', of: (sets) => sum(sets.map((s) => s.reps)) },
    { key: 'bestSet', unit: 'reps', of: (sets) => max(sets.map((s) => s.reps)) }];
  return [
    { key: 'maxWeight', unit: 'kg', of: (sets) => max(sets.map((s) => s.kg)) },
    { key: 'volume', unit: 'kg', of: (sets) => sum(sets.map((s) => s.kg * s.reps)) }];
}

// One point per live session that has a work set of the exercise, oldest first (two on one day: by save time).
export function exercisePoints(exerciseId, sessions) {
  return sessions
    .filter((s) => !s.deleted)
    .map((s) => ({ session: s, item: s.items.find((it) => it.exercise === exerciseId) }))
    .filter(({ item }) => item)
    .sort((a, b) => a.session.date.localeCompare(b.session.date) || a.session.updatedAt.localeCompare(b.session.updatedAt))
    .map(({ session, item }) => ({ date: session.date, routineName: session.routineName, sets: item.sets.filter((set) => !set.part || set.part === 'work') }))
    .filter((p) => p.sets.length);
}

export const dayMs = (day) => Date.parse(`${day}T12:00:00Z`);
export const daysBetween = (from, to) => Math.round((dayMs(to) - dayMs(from)) / DAY_MS);

export const inPeriod = (points, period, today) => points.filter((p) => daysBetween(p.date, today) <= period.days);

// "▲ +10 kg in 3 months", "▼ −2.5 kg", "same in 1 year". `format` writes a number.
export function changeWords(first, last, unit, words, format) {
  const diff = Math.round((last - first) * 100) / 100;
  if (!diff) return t('change.same', words);
  return `${diff > 0 ? '▲ +' : '▼ −'}${format(Math.abs(diff))}${unit ? ` ${unit}` : ''}${words ? ` ${words}` : ''}`;
}

// A "nice" step near span / count: 1, 2, 2.5 or 5 times a power of ten.
export function niceStep(span, count) {
  const raw = span / count, power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((f) => f * power).find((s) => s >= raw);
}

// The y range and gridlines: not from zero, with one step of room under the lowest point.
export function yAxis(values) {
  const lo = Math.min(...values), hi = Math.max(...values);
  const step = niceStep(Math.max(hi - lo, Math.abs(hi) * 0.1, 1), 4);
  let bottom = Math.floor(lo / step) * step;
  if (bottom === lo && bottom > 0) bottom -= step;
  let top = Math.ceil(hi / step) * step;
  if (top === hi) top += step;
  const ticks = [];
  for (let v = bottom; v <= top + step / 1000; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return { min: bottom, max: top, ticks };
}

// The index pairs [k - 1, k] of the gaps longer than BREAK_DAYS.
export const breaks = (points) => points.flatMap((p, k) => (k && daysBetween(points[k - 1].date, p.date) > BREAK_DAYS ? [[k - 1, k]] : []));
