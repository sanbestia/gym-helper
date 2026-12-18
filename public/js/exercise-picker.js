// The exercise search (docs/design/screens.md, Rutinas) and the form that creates or edits an
// exercise. Nueva sesión and Rutinas both use them.
import { builtInRecord, DEFAULT_STEP, loadAllNames, searchNames } from './catalog.js';
import { $, h, openDialog, submitButton } from './dom.js';
import { fold, MEANS, meansText, muscleName, num, parseNum } from './format.js';
import { t } from './i18n.js';
import { MUSCLES } from './shared/muscles.js';

const KINDS = ['kg', 'bw', 'time', 'cardio'];
const CREATE = 'create:';

// Resolves with the id of the chosen (or new) exercise, or null. `exclude` is a Set of ids.
export async function pickExercise(app, { exclude = new Set() } = {}) {
  const create = h('button', { class: 'btn wide', type: 'button', onclick: () => $('#dlg').close(`${CREATE}${list.search.value.trim()}`) });
  const list = exerciseSearch(app, {
    id: 'ex-q', exclude,
    row: (ex, detail) => h('button', { class: 'item', type: 'submit', value: ex.id }, rowText(ex, detail)),
    onQuery: (query) => { create.textContent = createText(query); },
  });
  const answer = await openDialog(t('picker.title'), [list.field, create, list.results, submitButton('cancel', t('cancel'), 'btn wide')]);
  if (answer.startsWith(CREATE)) return editExercise(app, null, answer.slice(CREATE.length));
  return app.exerciseById(answer) ? answer : null;
}

export const createText = (query) => (query ? t('picker.create', query) : t('picker.createNew'));
export const rowText = (ex, detail) => h('span', { class: 'grow' }, h('span', { class: 't' }, ex.name), h('span', { class: 's' }, detail));

// The search field over the exercises and its list in two groups (in your routines, others),
// for the picker and the Exercises view of Rutinas. `row` makes the button of one exercise.
export function exerciseSearch(app, { id, exclude = new Set(), query = '', row, onQuery = () => {} }) {
  const search = h('input', { id, type: 'search', autocomplete: 'off', value: query });
  const results = h('ul', { class: 'day-list pick-list' });
  const routinesOf = (exId) => app.liveRoutines().filter((r) => r.items.some((it) => it.exercise === exId));
  const item = (ex) => h('li', {}, row(ex, [t(`kind.${ex.kind}`), ...routinesOf(ex.id).map((r) => r.name)].join(' · ')));
  const showMatches = () => {
    const folded = fold(search.value.trim());
    const found = app.liveExercises()
      .filter((ex) => !exclude.has(ex.id) && (!folded || searchNames(ex).some((n) => fold(n).includes(folded))))
      .sort((a, b) => a.name.localeCompare(b.name));
    const used = found.filter((ex) => routinesOf(ex.id).length), other = found.filter((ex) => !routinesOf(ex.id).length);
    results.replaceChildren(
      ...(used.length ? [h('li', { class: 'group' }, t('picker.inRoutines')), ...used.map(item)] : []),
      ...(other.length ? [h('li', { class: 'group' }, t('picker.others')), ...other.map(item)] : []),
      ...(found.length ? [] : [h('li', { class: 'muted' }, t('picker.noMatch'))]));
    onQuery(search.value.trim());
  };
  search.oninput = showMatches;
  showMatches();
  // A failed load leaves the search on the names of the current language.
  loadAllNames().then(() => { if (search.value.trim()) showMatches(); }, () => {});
  return { search, results, field: h('div', { class: 'field' }, h('label', { for: id }, t('picker.search')), search) };
}

export async function editExercise(app, exercise, presetName = '') {
  if (exercise?.builtIn) return editBuiltIn(app, exercise);
  const start = exercise ?? { name: presetName, kind: 'kg', means: '', step: DEFAULT_STEP.kg, muscles: { p: [], s: [] } };
  const name = h('input', { id: 'f-name', autocomplete: 'off', value: start.name });
  // The kind is chosen once: past sessions depend on it, so an existing exercise shows it as text.
  const kind = exercise
    ? h('p', { id: 'f-kind', class: 'field-text' }, t(`kind.${exercise.kind}`))
    : h('select', { id: 'f-kind', class: 'select' },
      KINDS.map((key) => h('option', { value: key, selected: key === start.kind }, t(`kind.${key}`))));
  const kindLabel = exercise
    ? h('span', { class: 'field-label' }, t('form.kind'))
    : h('label', { for: 'f-kind' }, t('form.kind'));
  const gym = gymFields(start);
  if (!exercise) kind.onchange = () => gym.setKind(kind.value);
  const byName = [...MUSCLES].sort((a, b) => muscleName(a.id).localeCompare(muscleName(b.id)));
  const boxes = (role) => byName.map((m) => h('label', { class: 'check' },
    h('input', { type: 'checkbox', name: role, value: m.id, checked: start.muscles[role].includes(m.id) }), ` ${muscleName(m.id)}`));
  const main = boxes('p'), secondary = boxes('s');
  const picked = (labels) => labels.map((l) => l.firstChild).filter((box) => box.checked).map((box) => box.value);

  const check = (value) => (value !== 'save' ? '' : (!name.value.trim() && t('form.needsName')) || gym.problem());
  const answer = await openDialog(exercise ? t('form.edit') : t('form.create'), [
    h('div', { class: 'field' }, h('label', { for: 'f-name' }, t('form.name')), name),
    h('div', { class: 'field' }, kindLabel, kind, exercise && h('p', { class: 'muted' }, t('form.kindFixed'))),
    gym.nodes,
    h('fieldset', { class: 'mus-pick' }, h('legend', {}, t('form.main')), h('div', { class: 'check-grid' }, main)),
    h('fieldset', { class: 'mus-pick' }, h('legend', {}, t('form.secondary')), h('div', { class: 'check-grid' }, secondary)),
    formActions(),
  ], { check });
  if (answer !== 'save') return null;

  const mainIds = picked(main);
  const fields = {
    name: name.value.trim(), ...gym.values(),
    muscles: { p: mainIds, s: picked(secondary).filter((id) => !mainIds.includes(id)) },
  };
  const record = exercise
    ? { ...app.storedExercise(exercise.id), ...fields }
    : { id: newId(app, fields.name), deleted: false, kind: kind.value, sheetNames: [], ...fields };
  await app.saveRecords('exercises', [record]);
  return record.id;
}

async function editBuiltIn(app, exercise) {
  const gym = gymFields(exercise);
  const fact = (label, text) => h('div', { class: 'field' }, h('span', { class: 'field-label' }, label), h('p', { class: 'field-fact' }, text));
  const muscles = (ids) => (ids.length ? ids.map(muscleName).join(', ') : t('form.noMuscles'));
  const check = (value) => (value === 'save' ? gym.problem() : '');
  const answer = await openDialog(t('form.edit'), [
    h('p', { class: 'muted' }, t('form.builtInFixed')),
    fact(t('form.name'), exercise.name),
    fact(t('form.kind'), t(`kind.${exercise.kind}`)),
    fact(t('form.main'), muscles(exercise.muscles.p)),
    fact(t('form.secondary'), muscles(exercise.muscles.s)),
    gym.nodes,
    formActions(),
  ], { check });
  if (answer !== 'save') return null;
  await app.saveRecords('exercises', [builtInRecord(app.storedExercise(exercise.id), exercise, gym.values())]);
  return exercise.id;
}

// How the weight is logged, the step and the side: the fields that every exercise has. Cardio has
// no sides, so it hides the side box.
function gymFields(start) {
  const stored = start.means ?? '';
  const means = h('select', { id: 'f-means', class: 'select' },
    MEANS.map(([m]) => h('option', { value: m, selected: m === stored }, capitalized(meansText(m)))),
    !MEANS.some(([m]) => m === stored) && h('option', { value: stored, selected: true }, stored));
  const step = h('input', { id: 'f-step', inputmode: 'decimal', autocomplete: 'off', value: num(start.step ?? 0) });
  const stepLabel = h('label', { for: 'f-step' }, t(`form.step.${start.kind}`));
  const perSide = h('input', { id: 'f-side', type: 'checkbox', checked: !!start.perSide, aria: { describedby: 'f-side-hint' } });
  const side = h('div', { class: 'side-field', hidden: start.kind === 'cardio' },
    h('label', { class: 'check' }, perSide, ` ${t('form.perSide')}`),
    h('p', { class: 'muted', id: 'f-side-hint' }, t('form.perSideHint')));
  return {
    nodes: [
      h('div', { class: 'field' }, h('label', { for: 'f-means' }, t('form.means')), means),
      h('div', { class: 'field' }, stepLabel, step, h('p', { class: 'muted' }, t('form.stepHint'))),
      side,
    ],
    setKind(kind) {
      step.value = num(DEFAULT_STEP[kind]);
      stepLabel.textContent = t(`form.step.${kind}`);
      side.hidden = kind === 'cardio';
    },
    problem() {
      const n = parseNum(step.value);
      return Number.isFinite(n) && n >= 0 ? '' : t('form.badStep');
    },
    values: () => ({ means: means.value, step: parseNum(step.value), perSide: !side.hidden && perSide.checked }),
  };
}

const formActions = () => h('div', { class: 'row-actions' }, submitButton('save', t('form.save'), 'btn primary'), submitButton('cancel', t('cancel')));

// A list option starts with a capital; the same text stays lower case inside a sentence ("Peso: …").
const capitalized = (text) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

// An id from the name ("Press de banca" → "u-press-de-banca"), unique among all exercises. The
// prefix keeps it apart from the ids of the built-ins, also from those that a later version adds.
function newId(app, name) {
  const base = `u-${fold(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'ejercicio'}`;
  let id = base;
  for (let n = 2; app.exerciseById(id); n += 1) id = `${base}-${n}`;
  return id;
}
