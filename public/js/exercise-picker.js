// The exercise search (docs/design/screens.md, Rutinas) and the form that creates or edits an
// exercise. Nueva sesión and Rutinas both use them.
import { $, h, openDialog, submitButton } from './dom.js';
import { fold, num, parseNum } from './format.js';
import { MUSCLES } from './shared/muscles.js';

export const KIND_NAMES = { kg: 'Con peso', bw: 'Peso corporal', time: 'Tiempo', cardio: 'Cardio' };
const MEANS = ['', 'total de ambas mancuernas', 'pila / 2 (polea móvil)', 'discos', 'máquina', 'peso corporal'];
const DEFAULT_STEP = { kg: 2.5, bw: 1, time: 5, cardio: 0.5 };
const CREATE = 'create:';

// Resolves with the id of the chosen (or new) exercise, or null. `exclude` is a Set of ids.
export async function pickExercise(app, { exclude = new Set() } = {}) {
  const search = h('input', { id: 'ex-q', type: 'search', autocomplete: 'off' });
  const create = h('button', { class: 'btn wide', type: 'button', onclick: () => $('#dlg').close(`${CREATE}${search.value.trim()}`) });
  const results = h('ul', { class: 'day-list pick-list' });
  const routinesOf = (id) => app.liveRoutines().filter((r) => r.items.some((it) => it.exercise === id));
  const row = (ex) => h('li', {}, h('button', { class: 'item', type: 'submit', value: ex.id },
    h('span', { class: 'grow' }, h('span', { class: 't' }, ex.name),
      h('span', { class: 's' }, [KIND_NAMES[ex.kind], ...routinesOf(ex.id).map((r) => r.name)].join(' · ')))));
  const showMatches = () => {
    const query = fold(search.value.trim());
    const found = app.liveExercises()
      .filter((ex) => !exclude.has(ex.id) && (!query || [ex.name, ...(ex.sheetNames ?? [])].some((n) => fold(n).includes(query))))
      .sort((a, b) => a.name.localeCompare(b.name));
    const used = found.filter((ex) => routinesOf(ex.id).length), other = found.filter((ex) => !routinesOf(ex.id).length);
    results.replaceChildren(
      ...(used.length ? [h('li', { class: 'group' }, 'En tus rutinas'), ...used.map(row)] : []),
      ...(other.length ? [h('li', { class: 'group' }, 'Otros ejercicios'), ...other.map(row)] : []),
      ...(found.length ? [] : [h('li', { class: 'muted' }, 'Ningún ejercicio tiene ese nombre.')]));
    create.textContent = query ? `Crear «${search.value.trim()}»` : 'Crear un ejercicio nuevo';
  };
  search.oninput = showMatches;
  showMatches();
  const answer = await openDialog('Agregar ejercicio', [
    h('div', { class: 'field' }, h('label', { for: 'ex-q' }, 'Buscar por nombre'), search),
    create, results, submitButton('cancel', 'Cancelar', 'btn wide'),
  ]);
  if (answer.startsWith(CREATE)) return editExercise(app, null, answer.slice(CREATE.length));
  return app.exerciseById(answer) ? answer : null;
}

// Create (exercise null) or edit an exercise. Resolves with its id, or null when cancelled.
export async function editExercise(app, exercise, presetName = '') {
  const start = exercise ?? { name: presetName, kind: 'kg', means: '', step: DEFAULT_STEP.kg, muscles: { p: [], s: [] } };
  const name = h('input', { id: 'f-name', autocomplete: 'off', value: start.name });
  const kind = h('select', { id: 'f-kind', class: 'select', disabled: !!exercise },
    Object.entries(KIND_NAMES).map(([key, label]) => h('option', { value: key, selected: key === start.kind }, label)));
  const means = h('select', { id: 'f-means', class: 'select' },
    MEANS.map((m) => h('option', { value: m, selected: m === (start.means ?? '') }, m || 'nada especial')));
  const step = h('input', { id: 'f-step', inputmode: 'decimal', autocomplete: 'off', value: num(start.step ?? 0) });
  if (!exercise) kind.onchange = () => { step.value = num(DEFAULT_STEP[kind.value]); };
  const byName = [...MUSCLES].sort((a, b) => a.name.localeCompare(b.name));
  const boxes = (role) => byName.map((m) => h('label', { class: 'check' },
    h('input', { type: 'checkbox', name: role, value: m.id, checked: start.muscles[role].includes(m.id) }), ` ${m.name}`));
  const main = boxes('p'), secondary = boxes('s');
  const picked = (labels) => labels.map((l) => l.firstChild).filter((box) => box.checked).map((box) => box.value);

  const check = (value) => {
    if (value !== 'save') return '';
    if (!name.value.trim()) return 'Poné un nombre.';
    const n = parseNum(step.value);
    return Number.isFinite(n) && n >= 0 ? '' : 'Revisá "Cuánto sube o baja": tiene que ser un número de 0 o más.';
  };
  const answer = await openDialog(exercise ? 'Editar ejercicio' : 'Crear ejercicio', [
    h('div', { class: 'field' }, h('label', { for: 'f-name' }, 'Nombre'), name),
    h('div', { class: 'field' }, h('label', { for: 'f-kind' }, 'Tipo'), kind,
      exercise && h('p', { class: 'muted' }, 'El tipo no se cambia: las sesiones pasadas dependen de él.')),
    h('div', { class: 'field' }, h('label', { for: 'f-means' }, 'Qué significa el peso'), means),
    h('div', { class: 'field' }, h('label', { for: 'f-step' }, 'Cuánto sube o baja cada vez (kg o km/h)'), step),
    h('fieldset', { class: 'mus-pick' }, h('legend', {}, 'Músculos principales'), h('div', { class: 'check-grid' }, main)),
    h('fieldset', { class: 'mus-pick' }, h('legend', {}, 'Músculos secundarios'), h('div', { class: 'check-grid' }, secondary)),
    h('div', { class: 'row-actions' }, submitButton('save', 'Guardar ejercicio', 'btn primary'), submitButton('cancel', 'Cancelar')),
  ], { check });
  if (answer !== 'save') return null;

  const mainIds = picked(main);
  const fields = {
    name: name.value.trim(), means: means.value, step: parseNum(step.value),
    muscles: { p: mainIds, s: picked(secondary).filter((id) => !mainIds.includes(id)) },
  };
  const record = exercise
    ? { ...exercise, ...fields }
    : { id: newId(app, fields.name), deleted: false, kind: kind.value, sheetNames: [], ...fields };
  await app.saveRecords('exercises', [record]);
  return record.id;
}

// An id from the name ("Press de banca" → "press-de-banca"), unique among all exercises.
function newId(app, name) {
  const base = fold(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'ejercicio';
  let id = base;
  for (let n = 2; app.exerciseById(id); n += 1) id = `${base}-${n}`;
  return id;
}
