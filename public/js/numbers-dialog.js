// The dialog that edits the numbers of one set (kg and reps, km/h and minutes, or seconds).
import { h, openDialog, submitButton } from './dom.js';
import { num, parseNum } from './format.js';

// The fields for one value of this kind. `step` is the exercise's smallest change in kg.
export function fieldsFor(kind, v, step = 2.5) {
  if (kind === 'cardio') return [{ id: 'kmh', label: 'Velocidad (km/h)', value: v.kmh }, { id: 'min', label: 'Tiempo (min)', value: v.min }];
  if (kind === 'time') return [{ id: 'seconds', label: 'Segundos', value: v.seconds, integer: true }];
  if (v.kg == null) return [{ id: 'reps', label: 'Repeticiones', value: v.reps, integer: true }];
  return [{ id: 'kg', label: `Peso (kg, de a ${num(step)})`, value: v.kg }, { id: 'reps', label: 'Repeticiones', value: v.reps, integer: true }];
}

// Resolves with { [field id]: number }, or null when the user cancels.
export async function askNumbers(title, subtitle, fields) {
  const inputs = fields.map((f) => h('input', { id: `f-${f.id}`, inputmode: f.integer ? 'numeric' : 'decimal', value: num(f.value), autocomplete: 'off' }));
  const body = [
    h('p', { class: 'muted' }, subtitle),
    fields.map((f, k) => h('div', { class: 'field' }, h('label', { for: `f-${f.id}` }, f.label), inputs[k])),
    h('div', { class: 'row-actions' }, submitButton('save', 'Guardar', 'btn primary'), submitButton('cancel', 'Cancelar')),
  ];
  const read = () => Object.fromEntries(fields.map((f, k) => [f.id, parseNum(inputs[k].value)]));
  const check = (value) => {
    if (value !== 'save') return '';
    const bad = fields.find((f) => { const v = read()[f.id]; return !Number.isFinite(v) || v < 0 || (f.integer && !Number.isInteger(v)); });
    return bad ? `Revisá "${bad.label}": tiene que ser un número${bad.integer ? ' entero' : ''} de 0 o más.` : '';
  };
  return (await openDialog(title, body, { check })) === 'save' ? read() : null;
}
