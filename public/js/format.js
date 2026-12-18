// The text of the screens in the current language (i18n.js): numbers, dates, sets and the
// reasons of the targets.
import { t } from './i18n.js';
import { CARDIO_STEP_KMH, nextTargets } from './shared/progression.js';

export const FEELS = ['facil', 'desafiante', 'demasiado'];
// What the weight of an exercise means. The stored value is the Spanish text of the first
// version of the app (and of the sheet import); the screen shows it in the current language.
export const MEANS = [['', 'none'], ['total de ambas mancuernas', 'both'], ['pila / 2 (polea móvil)', 'stack'], ['discos', 'plates'], ['máquina', 'machine'], ['peso corporal', 'bodyWeight']];
export const muscleName = (id) => t(`muscle.${id}`);
export const meansText = (stored) => { const key = MEANS.find(([value]) => value === stored)?.[1]; return key ? t(`means.${key}`) : stored; };
export const feelName = (feel) => (FEELS.includes(feel) ? t(`feel.${feel}`) : null);
const DAY_MS = 86_400_000;

export const num = (v) => String(Math.round(v * 100) / 100).replace('.', t('decimal'));
// Both a comma and a point are a decimal mark, in either language.
export const parseNum = (text) => Number(String(text).trim().replace(',', '.'));
export const fold = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Dates are local calendar days, 'YYYY-MM-DD'.
export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateOf = (day) => new Date(`${day}T12:00:00`);
export const shortDate = (day) => t('shortDate', dateOf(day));
export const daysBetween = (from, to) => Math.round((dateOf(to) - dateOf(from)) / DAY_MS);

// A body-weight or timed set can carry extra weight in `kg`; null (or 0) means none.
const hasExtra = (v) => v.kg > 0;

const LONG_BIG_CHARS = 5;   // "102,5", "+17,5", "12:30": the plate draws these smaller

// A time in seconds as minutes and seconds: 45 → "0:45", 180 → "3:00".
export function clock(seconds) {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
const timeWords = (seconds) => t('plate.time', Math.floor(Math.round(seconds) / 60), Math.round(seconds) % 60);

// The text of one plate: { big, reps, text, long } (text is for screen readers).
export function plateLabel(kind, v) {
  const label = plateText(kind, v);
  return { ...label, long: label.big.length >= LONG_BIG_CHARS };
}

function plateText(kind, v) {
  if (kind === 'cardio') return { big: num(v.kmh), reps: `${num(v.min)} min`, text: `${num(v.kmh)} km/h, ${num(v.min)} min` };
  if (kind === 'time') {
    if (!hasExtra(v)) return { big: clock(v.seconds), reps: '', text: timeWords(v.seconds) };
    return { big: clock(v.seconds), reps: `+${num(v.kg)}`, text: t('plate.timeExtra', timeWords(v.seconds), num(v.kg)) };
  }
  if (kind === 'bw' || v.kg == null) {
    if (!hasExtra(v)) return { big: t('bodyWeightShort'), reps: `× ${v.reps}`, text: t('plate.bodyWeight', v.reps) };
    return { big: `+${num(v.kg)}`, reps: `× ${v.reps}`, text: t('plate.bodyWeightExtra', num(v.kg), v.reps) };
  }
  return { big: num(v.kg), reps: `× ${v.reps}`, text: `${num(v.kg)} kg × ${v.reps}` };
}

export function shortValue(kind, v) {
  if (kind === 'cardio') return `${num(v.kmh)} km/h · ${num(v.min)} min`;
  if (kind === 'time') return hasExtra(v) ? `${clock(v.seconds)} + ${num(v.kg)} kg` : clock(v.seconds);
  if (kind === 'bw' || v.kg == null) return hasExtra(v) ? `${t('bodyWeightShort')} + ${num(v.kg)} × ${v.reps}` : `${t('bodyWeightShort')} × ${v.reps}`;
  return `${num(v.kg)} × ${v.reps}`;
}

const lastTime = (feel) => (feel ? t('reason.lastFeel', feelName(feel).toLowerCase()) : t('reason.noFeel'));

// Why the target is what it is, from the routine item's `reason` ({ feel, change }).
export function reasonText(kind, reason) {
  if (!reason) return '';
  const { feel, change } = reason;
  if (kind === 'cardio') {
    if (!change) return t('reason.sameSpeed', lastTime(feel));
    return t('reason.speed', change.deltaKmh > 0, num(Math.abs(change.deltaKmh)), lastTime(feel));
  }
  if (kind !== 'kg') return t('reason.fixed');
  if (!change) return t('reason.sameWeight', lastTime(feel));
  const sign = change.deltaKg > 0 ? '+' : '−';
  return t('reason.weight', change.deltaKg > 0, change.set + 1, `${sign}${num(Math.abs(change.deltaKg))}`, lastTime(feel));
}

// "Next time: …" after the user answers the survey.
export function previewText(exercise, sets, feel) {
  if (exercise.kind !== 'kg' && exercise.kind !== 'cardio') return t('preview.fixed');
  const next = nextTargets(exercise, sets, feel);
  if (exercise.kind === 'cardio') {
    if (!next.change) return t('preview.sameSpeed');
    return t('preview.speed', `${next.change.deltaKmh > 0 ? '+' : '−'}${num(CARDIO_STEP_KMH)}`);
  }
  if (!next.change) return t('preview.sameWeight');
  return t('preview.weight', next.change.set + 1, num(next.sets[next.change.set].kg));
}

// One line of the "update the routine?" dialog.
export function changeText(change, nameOf) {
  const name = nameOf(change.exercise);
  switch (change.type) {
    case 'add': return t('change.add', name);
    case 'remove': return t('change.remove', name);
    case 'sets':
    case 'cardioSets': return t('change.sets', name, change.from, change.to);
    case 'reps': return t('change.reps', name, change.from.join(', '), change.to.join(', '));
    case 'warmup': return t('change.warmup', name, change.on);
    case 'cooldown': return t('change.cooldown', name, change.on);
    default: return name;
  }
}

const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// The sync status in a few words, for the top bar.
export function syncText({ state, at, pending }) {
  if (state === 'expired') return t('sync.expired');
  if (state === 'offline') return pending ? t('sync.offlinePending', pending) : t('sync.offline');
  if (state === 'other-account') return t('sync.otherAccount');
  if (state === 'not-configured') return t('sync.local');
  if (state === 'error') return t('sync.error');
  if (pending) return t('sync.pending', pending);
  if (state === 'syncing') return t('sync.syncing');
  return at ? t('sync.ok', hhmm(at)) : t('sync.local');
}

// The same status with what to do, for Ajustes.
export function syncDetail({ state, detail }) {
  switch (state) {
    case 'expired': return t('sync.detail.expired');
    case 'offline': return t('sync.detail.offline');
    case 'other-account': return t('sync.detail.otherAccount');
    case 'not-configured': return t('sync.detail.notConfigured');
    case 'error': return t('sync.detail.error', detail);
    default: return '';
  }
}

export const monthTitle = (day) => t('monthTitle', dateOf(day));
export const longDate = (day) => t('longDate', dateOf(day));

// A count of sets that can be fractional (a secondary muscle counts 0.5): "1 set", "1.5 sets".
export const setsText = (n) => t('setsDecimal', num(n), n);
