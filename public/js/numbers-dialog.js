// The dialog that edits the numbers of one set (kg and reps, km/h and minutes, or a time).
import { h, openDialog, submitButton } from './dom.js';
import { num, parseNum } from './format.js';
import { t } from './i18n.js';

// The fields for one value of this kind. `step` is the exercise's smallest change in kg.
// Body-weight and timed sets have an optional extra weight: 0 or empty saves `kg: null`.
export function fieldsFor(kind, v, step = 2.5) {
  const extra = { id: 'kg', label: t('numbers.extra'), value: v.kg ?? 0, zeroIsNone: true };
  const reps = { id: 'reps', label: t('numbers.reps'), value: v.reps, integer: true };
  if (kind === 'cardio') return [{ id: 'kmh', label: t('numbers.speed'), value: v.kmh }, { id: 'min', label: t('numbers.time'), value: v.min }];
  if (kind === 'time') return [{ id: 'seconds', label: t('numbers.clock'), value: v.seconds, integer: true, clock: true }, extra];
  if (kind === 'bw') return [extra, reps];
  return [{ id: 'kg', label: t('numbers.weight', num(step)), value: v.kg }, reps];
}

// Resolves with { [field id]: number }, or null when the user cancels.
export async function askNumbers(title, subtitle, fields) {
  const boxes = fields.map(fieldBox);
  const body = [
    h('p', { class: 'muted' }, subtitle),
    boxes.map((box) => box.node),
    h('div', { class: 'row-actions' }, submitButton('save', t('numbers.save'), 'btn primary'), submitButton('cancel', t('cancel'))),
  ];
  const read = () => Object.fromEntries(fields.map((f, k) => {
    const value = boxes[k].read();
    return [f.id, f.zeroIsNone && value === 0 ? null : value];
  }));
  const check = (value) => {
    if (value !== 'save') return '';
    const bad = fields.find((f) => { const v = read()[f.id]; return !(f.zeroIsNone && v === null) && (!Number.isFinite(v) || v < 0 || (f.integer && !Number.isInteger(v))); });
    return bad ? t('numbers.bad', bad.label, bad.integer) : '';
  };
  return (await openDialog(title, body, { check })) === 'save' ? read() : null;
}

const numberInput = (id, value, integer, name) => h('input', { id, inputmode: integer ? 'numeric' : 'decimal', value: num(value), autocomplete: 'off', 'aria-label': name });

// One field: { node, read() }. A clock field (a time in seconds) has a box for the minutes and
// one for the seconds, because a phone's number pad has no colon; an empty box counts as 0.
// The boxes show the short units, as on the plates, and screen readers read the full words.
function fieldBox(f) {
  if (!f.clock) {
    const input = numberInput(`f-${f.id}`, f.value, f.integer);
    return { node: h('div', { class: 'field' }, h('label', { for: input.id }, f.label), input), read: () => parseNum(input.value) };
  }
  const total = Math.round(f.value ?? 0);
  const minutes = numberInput(`f-${f.id}-min`, Math.floor(total / 60), true, t('numbers.minutes'));
  const seconds = numberInput(`f-${f.id}-sec`, total % 60, true, t('numbers.seconds'));
  const part = (input, unit) => h('label', { class: 'clock-part' }, input, h('span', { 'aria-hidden': 'true' }, unit));
  return {
    node: h('fieldset', { class: 'field clock' }, h('legend', {}, f.label),
      h('div', { class: 'clock-row' }, part(minutes, 'min'), part(seconds, 's'))),
    read: () => parseNum(minutes.value) * 60 + parseNum(seconds.value),
  };
}
