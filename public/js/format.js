// The Spanish text of the screens: numbers, dates, sets and the reasons of the targets.
import { CARDIO_STEP_KMH, nextTargets } from './shared/progression.js';

export const FEELS = [['facil', 'Fácil'], ['desafiante', 'Desafiante'], ['demasiado', 'Demasiado']];
const feelWord = Object.fromEntries(FEELS.map(([key, word]) => [key, word.toLowerCase()]));
const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DAY_MS = 86_400_000;

export const num = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
export const parseNum = (text) => Number(String(text).trim().replace(',', '.'));
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const fold = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Dates are local calendar days, 'YYYY-MM-DD'.
export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateOf = (day) => new Date(`${day}T12:00:00`);
export const shortDate = (day) => { const d = dateOf(day); return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
export const daysBetween = (from, to) => Math.round((dateOf(to) - dateOf(from)) / DAY_MS);

// A body-weight or timed set can carry extra weight in `kg`; null (or 0) means none.
const hasExtra = (v) => v.kg > 0;

const LONG_BIG_CHARS = 5;   // "102,5", "+17,5", "120 s": the plate draws these smaller

// The text of one plate: { big, reps, text, long } (text is for screen readers).
export function plateLabel(kind, v) {
  const label = plateText(kind, v);
  return { ...label, long: label.big.length >= LONG_BIG_CHARS };
}

function plateText(kind, v) {
  if (kind === 'cardio') return { big: num(v.kmh), reps: `${num(v.min)} min`, text: `${num(v.kmh)} km/h, ${num(v.min)} min` };
  if (kind === 'time') {
    if (!hasExtra(v)) return { big: `${v.seconds} s`, reps: '', text: `${v.seconds} segundos` };
    return { big: `${v.seconds} s`, reps: `+${num(v.kg)}`, text: `${v.seconds} segundos con ${num(v.kg)} kg extra` };
  }
  if (kind === 'bw' || v.kg == null) {
    if (!hasExtra(v)) return { big: 'PC', reps: `× ${v.reps}`, text: `peso corporal × ${v.reps}` };
    return { big: `+${num(v.kg)}`, reps: `× ${v.reps}`, text: `peso corporal más ${num(v.kg)} kg × ${v.reps}` };
  }
  return { big: num(v.kg), reps: `× ${v.reps}`, text: `${num(v.kg)} kg × ${v.reps}` };
}

export function shortValue(kind, v) {
  if (kind === 'cardio') return `${num(v.kmh)} km/h · ${num(v.min)} min`;
  if (kind === 'time') return hasExtra(v) ? `${v.seconds} s + ${num(v.kg)} kg` : `${v.seconds} s`;
  if (kind === 'bw' || v.kg == null) return hasExtra(v) ? `PC + ${num(v.kg)} × ${v.reps}` : `PC × ${v.reps}`;
  return `${num(v.kg)} × ${v.reps}`;
}

const lastTime = (feel) => (feel ? `la última vez fue ${feelWord[feel]}` : 'la última vez no marcaste cómo estuvo');

// Why the target is what it is, from the routine item's `reason` ({ feel, change }).
export function reasonText(kind, reason) {
  if (!reason) return '';
  const { feel, change } = reason;
  if (kind === 'cardio') {
    if (!change) return `Misma velocidad: ${lastTime(feel)}`;
    return `${change.deltaKmh > 0 ? 'Sube' : 'Baja'} ${num(Math.abs(change.deltaKmh))} km/h: ${lastTime(feel)}`;
  }
  if (kind !== 'kg') return 'Peso corporal o tiempo: el objetivo no cambia';
  if (!change) return `Mismo peso: ${lastTime(feel)}`;
  const sign = change.deltaKg > 0 ? '+' : '−';
  return `${change.deltaKg > 0 ? 'Sube' : 'Baja'} la serie ${change.set + 1} (${sign}${num(Math.abs(change.deltaKg))} kg): ${lastTime(feel)}`;
}

// "La próxima vez: …" after the user answers the survey.
export function previewText(exercise, sets, feel) {
  if (exercise.kind !== 'kg' && exercise.kind !== 'cardio') return 'Peso corporal o tiempo: el objetivo no cambia.';
  const next = nextTargets(exercise, sets, feel);
  if (exercise.kind === 'cardio') {
    if (!next.change) return 'La próxima vez: la misma velocidad.';
    return `La próxima vez: ${next.change.deltaKmh > 0 ? '+' : '−'}${num(CARDIO_STEP_KMH)} km/h en cada serie.`;
  }
  if (!next.change) return 'La próxima vez: los mismos pesos.';
  return `La próxima vez: serie ${next.change.set + 1} a ${num(next.sets[next.change.set].kg)} kg.`;
}

// One line of the "update the routine?" dialog.
export function changeText(change, nameOf) {
  const name = nameOf(change.exercise);
  switch (change.type) {
    case 'add': return `Agregar ${name}`;
    case 'remove': return `Quitar ${name}`;
    case 'sets':
    case 'cardioSets': return `${name}: de ${change.from} a ${plural(change.to, 'serie', 'series')}`;
    case 'warmup': return `${name}: ${change.on ? 'agregar' : 'quitar'} el calentamiento`;
    case 'cooldown': return `${name}: ${change.on ? 'agregar' : 'quitar'} el enfriamiento`;
    default: return name;
  }
}

const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// The sync status in a few words, for the top bar.
export function syncText({ state, at, pending }) {
  if (state === 'expired') return 'Tu sesión venció';
  if (state === 'offline') return pending ? `Sin conexión · ${plural(pending, 'cambio', 'cambios')} sin subir` : 'Sin conexión';
  if (state === 'other-account') return 'Otra cuenta: no se sincroniza';
  if (state === 'not-configured') return 'Guardado en este dispositivo';
  if (state === 'error') return 'No se pudo sincronizar';
  if (pending) return `${plural(pending, 'cambio', 'cambios')} sin subir`;
  if (state === 'syncing') return 'Sincronizando…';
  return at ? `Sincronizado ${hhmm(at)}` : 'Guardado en este dispositivo';
}

// The same status with what to do, for Ajustes.
export function syncDetail({ state, detail }) {
  switch (state) {
    case 'expired': return 'Tu sesión venció. Los datos de este dispositivo están a salvo: volvé a entrar y se suben.';
    case 'offline': return 'Sin conexión. Todo queda guardado en este dispositivo y se sube cuando vuelva la señal.';
    case 'other-account': return 'Entraste con otra cuenta. Los datos de este dispositivo son de la cuenta anterior, así que no se suben. Cerrá sesión y volvé a entrar con la cuenta de antes.';
    case 'not-configured': return 'El servidor todavía no tiene el login configurado. Todo queda guardado en este dispositivo.';
    case 'error': return `No se pudo sincronizar (${detail}). Probá de nuevo en un rato.`;
    default: return '';
  }
}

const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const monthTitle = (day) => { const d = dateOf(day); const m = MONTH_NAMES[d.getMonth()]; return `${m[0].toUpperCase()}${m.slice(1)} ${d.getFullYear()}`; };
export const longDate = (day) => { const d = dateOf(day); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
export const feelName = (feel) => FEELS.find(([key]) => key === feel)?.[1] ?? null;

// A count of sets that can be fractional (a secondary muscle counts 0.5): "1 serie", "1,5 series".
export const setsText = (n) => `${num(n)} ${n === 1 ? 'serie' : 'series'}`;
