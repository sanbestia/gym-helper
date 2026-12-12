// The numbers of Evolución (docs/design/screens.md): one point per session of an exercise,
// the measures of each kind, the period, and the axis steps. No screen code here.

export const BREAK_DAYS = 21;   // a longer gap between sessions is drawn dashed
export const PERIODS = [
  { key: '3m', label: '3 meses', days: 92, words: 'en 3 meses' },
  { key: '1a', label: '1 año', days: 366, words: 'en 1 año' },
  { key: 'todo', label: 'Todo', days: Infinity, words: 'desde el inicio' },
];
const DAY_MS = 86_400_000;

const sum = (values) => values.reduce((a, b) => a + b, 0);
const max = (values) => Math.max(...values);

// The measures of each kind; the first one is the default.
export function measuresFor(kind) {
  if (kind === 'cardio') return [
    { name: 'Velocidad máxima', unit: 'km/h', of: (sets) => max(sets.map((s) => s.kmh)) },
    { name: 'Minutos de trabajo', unit: 'min', of: (sets) => sum(sets.map((s) => s.min)) }];
  if (kind === 'time') return [{ name: 'Mejor serie', unit: 's', of: (sets) => max(sets.map((s) => s.seconds)) }];
  if (kind === 'bw') return [
    { name: 'Repeticiones en total', unit: 'reps', of: (sets) => sum(sets.map((s) => s.reps)) },
    { name: 'Mejor serie', unit: 'reps', of: (sets) => max(sets.map((s) => s.reps)) }];
  return [
    { name: 'Peso máximo', unit: 'kg', of: (sets) => max(sets.map((s) => s.kg)) },
    { name: 'Volumen (kg × reps)', unit: 'kg', of: (sets) => sum(sets.map((s) => s.kg * s.reps)) }];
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

// "▲ +10 kg en 3 meses", "▼ −2,5 kg", "igual en 1 año". `format` writes a number.
export function changeWords(first, last, unit, words, format) {
  const diff = Math.round((last - first) * 100) / 100;
  if (!diff) return `igual${words ? ` ${words}` : ''}`;
  return `${diff > 0 ? '▲ +' : '▼ −'}${format(Math.abs(diff))} ${unit}${words ? ` ${words}` : ''}`;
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
