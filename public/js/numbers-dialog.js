// The dialog that edits the numbers of one set (kg and reps, km/h and minutes, or seconds).
import { h, openDialog, submitButton } from './dom.js';
import { num, parseNum } from './format.js';
import { t } from './i18n.js';

// The fields for one value of this kind. `step` is the exercise's smallest change in kg.
// Body-weight and timed sets have an optional extra weight: 0 or empty saves `kg: null`.
export function fieldsFor(kind, v, step = 2.5) {
  const extra = { id: 'kg', label: t('numbers.extra'), value: v.kg ?? 0, zeroIsNone: true };
  const reps = { id: 'reps', label: t('numbers.reps'), value: v.reps, integer: true };
  if (kind === 'cardio') return [{ id: 'kmh', label: t('numbers.speed'), value: v.kmh }, { id: 'min', label: t('numbers.time'), value: v.min }];
  if (kind === 'time') return [{ id: 'seconds', label: t('numbers.seconds'), value: v.seconds, integer: true }, extra];
  if (kind === 'bw') return [extra, reps];
  return [{ id: 'kg', label: t('numbers.weight', num(step)), value: v.kg }, reps];
}

// Resolves with { [field id]: number }, or null when the user cancels.
export async function askNumbers(title, subtitle, fields) {
  const inputs = fields.map((f) => h('input', { id: `f-${f.id}`, inputmode: f.integer ? 'numeric' : 'decimal', value: num(f.value), autocomplete: 'off' }));
  const body = [
    h('p', { class: 'muted' }, subtitle),
    fields.map((f, k) => h('div', { class: 'field' }, h('label', { for: `f-${f.id}` }, f.label), inputs[k])),
    h('div', { class: 'row-actions' }, submitButton('save', t('numbers.save'), 'btn primary'), submitButton('cancel', t('cancel'))),
  ];
  const read = () => Object.fromEntries(fields.map((f, k) => {
    const value = parseNum(inputs[k].value);
    return [f.id, f.zeroIsNone && value === 0 ? null : value];
  }));
  const check = (value) => {
    if (value !== 'save') return '';
    const bad = fields.find((f) => { const v = read()[f.id]; return !(f.zeroIsNone && v === null) && (!Number.isFinite(v) || v < 0 || (f.integer && !Number.isInteger(v))); });
    return bad ? t('numbers.bad', bad.label, bad.integer) : '';
  };
  return (await openDialog(title, body, { check })) === 'save' ? read() : null;
}
