// Rutinas (docs/design/screens.md): change the plan. The list is #rutinas, the editor
// #rutinas/<routine id>. Changes apply from the next session; past sessions keep their copy.
import { $, announce, fill, h, openDialog, submitButton, toast } from '../dom.js';
import { exerciseNameButton, showExerciseInfo } from '../exercise-info.js';
import { createText, editExercise, exerciseSearch, pickExercise, rowText } from '../exercise-picker.js';
import { meansText, num, plateLabel } from '../format.js';
import { t } from '../i18n.js';
import { askNumbers, fieldsFor } from '../numbers-dialog.js';
import { cardioParts, defaultItem } from '../session.js';
import { dragHandle, makeSortable } from '../sortable.js';

const sortableRoots = new WeakSet();
let selectNameOf = null;   // the routine just created: its name field opens selected
// The list shows the routines or the exercises; the search of the exercises stays between draws.
const listState = { view: 'routines', query: '' };

export function renderRutinas(root, app, routineId) {
  const redraw = () => renderRutinas(root, app, routineId);
  if (!sortableRoots.has(root)) {
    sortableRoots.add(root);
    makeSortable(root, {
      onMove: (list, order, movedId) => reorder(root, app, list.dataset.sort, order, movedId),
      onCancel: () => renderRutinas(root, app, route(root)),
    });
  }
  root.dataset.routine = routineId ?? '';
  if (routineId) {
    const routine = app.routineById(routineId);
    if (routine) return fill(root, editor(app, routine, redraw));
    return fill(root, h('div', { class: 'empty' }, h('p', {}, t('rutinas.gone')),
      h('a', { class: 'btn', href: '#rutinas' }, t('rutinas.back'))));
  }
  fill(root, listSwitch(redraw), listState.view === 'exercises' ? exerciseList(app, redraw) : routineList(app));
}

const route = (root) => root.dataset.routine || null;
const exerciseName = (app, id) => app.exerciseById(id)?.name ?? id;
const save = (app, routine) => app.saveRecords('routines', [routine]);
// Each action starts from the saved routine: the one of the last draw can be older (a rename
// does not redraw).
const current = (app, routine) => app.routineById(routine.id);

// ---------- the list ----------
const listSwitch = (redraw) => h('div', { class: 'seg two', role: 'group', aria: { label: t('rutinas.show') } },
  [['routines', t('view.rutinas')], ['exercises', t('rutinas.exercises')]].map(([key, label]) => h('button', {
    type: 'button', aria: { pressed: listState.view === key }, onclick: () => { listState.view = key; redraw(); },
  }, label)));

// Every exercise, with the search of the picker. A tap opens its sheet; there is no weight here.
function exerciseList(app, redraw) {
  const create = h('button', { class: 'btn wide', type: 'button', onclick: async () => {
    if (await editExercise(app, null, list.search.value.trim())) { redraw(); toast(t('rutinas.exerciseSaved')); }
  } });
  const list = exerciseSearch(app, {
    id: 'exl-q', query: listState.query,
    row: (ex, detail) => h('button', { class: 'item', type: 'button', onclick: () => openSheet(app, ex.id, redraw) }, rowText(ex, detail)),
    onQuery: (query) => { listState.query = query; create.textContent = createText(query); },
  });
  return [h('p', { class: 'muted' }, t('rutinas.exercisesHelp')), list.field, create, list.results];
}

async function openSheet(app, id, redraw) {
  if ((await showExerciseInfo(app, id, { canEdit: true })) !== 'edit') return;
  if (await editExercise(app, app.exerciseById(id))) { redraw(); toast(t('rutinas.exerciseSaved')); }
}

function routineList(app) {
  const routines = app.liveRoutines();
  const create = h('button', { class: 'btn wide gap-top', type: 'button', onclick: () => createRoutine(app) }, t('rutinas.new'));
  if (!routines.length) {
    return [h('div', { class: 'empty' }, h('p', {}, t('rutinas.empty'))), create];
  }
  const next = app.nextRoutineId();
  return [
    h('p', { class: 'muted' }, t('rutinas.order')),
    h('ul', { class: 'list', data: { sort: 'routines' } }, routines.map((r, i) => h('li', { class: 'sort-row', data: { sortId: r.id } },
      dragHandle(t('rutinas.moveRoutine', r.name)),
      h('a', { class: 'item', href: `#rutinas/${encodeURIComponent(r.id)}` },
        h('span', { class: 'grow' }, h('span', { class: 't' }, `${i + 1}. ${r.name}`), h('span', { class: 's' }, routineSummary(app, r))),
        r.id === next && h('span', { class: 'tag' }, t('next')))))),
    create,
  ];
}

function routineSummary(app, routine) {
  const strength = routine.items.filter((it) => !it.cardio).length;
  const cardio = routine.items.filter((it) => it.cardio).map((it) => exerciseName(app, it.exercise));
  return [t('exercises', strength), ...(cardio.length ? cardio : [t('rutinas.noCardio')])].join(' · ');
}

async function createRoutine(app) {
  const routines = app.liveRoutines();
  const taken = new Set(routines.map((r) => r.name));
  const base = t('rutinas.newName');
  let name = base;
  for (let n = 2; taken.has(name); n += 1) name = `${base} ${n}`;
  const order = Math.max(0, ...routines.map((r) => r.order)) + 1;
  const routine = { id: `r-${crypto.randomUUID()}`, name, order, items: [], deleted: false };
  await save(app, routine);
  selectNameOf = routine.id;
  location.hash = `#rutinas/${encodeURIComponent(routine.id)}`;
}

// ---------- the editor ----------
function editor(app, routine, redraw) {
  const name = h('input', { id: 'rut-name', autocomplete: 'off', value: routine.name, onchange: () => rename(app, routine, name) });
  if (selectNameOf === routine.id) {
    selectNameOf = null;
    queueMicrotask(() => { name.focus(); name.select(); });
  }
  const change = (edit, message) => async () => {
    const copy = structuredClone(current(app, routine));
    if ((await edit(copy)) === false) return;
    await save(app, copy);
    redraw();
    if (message) toast(message);
  };
  return [
    h('a', { class: 'btn back', href: '#rutinas' }, t('rutinas.back')),
    h('div', { class: 'field' }, h('label', { for: 'rut-name' }, t('rutinas.name')), name),
    h('p', { class: 'muted' }, t('rutinas.editorHelp')),
    routine.items.length
      ? h('ul', { class: 'list', data: { sort: 'items' } }, routine.items.map((item, i) => itemRow(app, routine, item, i, change, redraw)))
      : h('p', { class: 'muted' }, t('rutinas.noExercises')),
    h('button', { class: 'btn wide gap-top', type: 'button', onclick: () => addItem(app, routine, redraw) }, t('rutinas.addExercise')),
    h('button', { class: 'btn danger wide gap-top-lg', type: 'button', onclick: () => deleteRoutine(app, routine) }, t('rutinas.delete')),
  ];
}

function itemRow(app, routine, item, i, change, redraw) {
  const exercise = app.exerciseById(item.exercise);
  const name = exerciseName(app, item.exercise);
  const kind = exercise?.kind ?? (item.cardio ? 'cardio' : 'kg');
  const at = (copy) => copy.items[i];
  // A target changed by hand: the reason of the last progression no longer applies.
  const target = (edit) => change(async (copy) => { if ((await edit(at(copy))) === false) return false; delete at(copy).reason; });
  return h('li', { class: 'sort-row', data: { sortId: item.exercise } },
    dragHandle(t('rutinas.moveExercise', name)),
    h('div', { class: 'ex edit' }, h('div', { class: 'ex-body' },
      h('div', { class: 'edit-head' }, h('p', { class: 't' }, exerciseNameButton(app, item.exercise, name)),
        exercise && h('button', { class: 'btn small', type: 'button', onclick: async () => { if (await editExercise(app, exercise)) { redraw(); toast(t('rutinas.exerciseSaved')); } } }, t('rutinas.editExercise')),
        h('button', { class: 'btn small', type: 'button', onclick: () => removeItem(app, routine, i, name, redraw) }, t('rutinas.remove'))),
      item.cardio ? cardioTargets(item, name, target, change, i) : strengthTargets(exercise, kind, item, name, target),
      setCounter(item, target))));
}

function strengthTargets(exercise, kind, item, name, target) {
  const note = kind === 'kg'
    ? `${t('rutinas.step', num(exercise?.step ?? 2.5))}${exercise?.means ? ` · ${meansText(exercise.means)}` : ''}`
    : (exercise?.means && meansText(exercise.means)) || t(`kind.${kind}`);
  return [
    h('p', { class: 'note' }, note),
    h('div', { class: 'plates', style: { '--n': String(Math.min(item.sets.length, 4)) } }, item.sets.map((value, k) => targetPlate(
      kind, value, t('setN', k + 1), t('rutinas.targetSet', k + 1),
      target(async (it) => {
        const result = await askNumbers(t('rutinas.targetSet', k + 1), name, fieldsFor(kind, value, exercise?.step));
        if (!result) return false;
        Object.assign(it.sets[k], result);
        toast(t('rutinas.targetSaved'));
      }),
    ))),
  ];
}

function cardioTargets(item, name, target, change, i) {
  const parts = cardioParts(item.cardio);
  const label = (p) => (p.part === 'warmup' ? t('warmup') : p.part === 'cooldown' ? t('cooldown') : t('setN', +p.key.slice(1) + 1));
  const partOf = (cardio, key) => cardioParts(cardio).find((p) => p.key === key).value;
  const box = (part, text) => h('label', { class: 'check' }, h('input', {
    type: 'checkbox', checked: item.cardio[part].on,
    onchange: change((copy) => { copy.items[i].cardio[part].on = !copy.items[i].cardio[part].on; }),
  }), ` ${text}`);
  const { rest, sets } = item.cardio;
  return [
    h('p', { class: 'note' }, t('rutinas.cardioHelp')),
    h('div', { class: 'plates', style: { '--n': String(Math.min(parts.length, 4)) } }, parts.map((p) => targetPlate(
      'cardio', p.value, p.part === 'warmup' ? t('warmupShort') : p.part === 'cooldown' ? t('cooldownShort') : label(p), t('rutinas.targetPart', label(p)),
      target(async (it) => {
        const result = await askNumbers(t('rutinas.targetPart', label(p)), name, fieldsFor('cardio', p.value));
        if (!result) return false;
        Object.assign(partOf(it.cardio, p.key), result);
        toast(t('rutinas.targetSaved'));
      }),
      p.part !== 'work',
    ))),
    sets.length >= 2 && h('button', {
      class: 'rest-btn', type: 'button',
      onclick: change(async (copy) => {
        const result = await askNumbers(t('restBetween'), name, fieldsFor('cardio', rest));
        if (!result) return false;
        Object.assign(copy.items[i].cardio.rest, result);
      }),
    }, t('restBetweenLine'), h('b', {}, t('restValue', num(rest.min), num(rest.kmh)))),
    h('div', { class: 'checks' }, box('warmup', t('warmup')), box('cooldown', t('cooldown'))),
  ];
}

function targetPlate(kind, value, unit, what, onclick, quiet = false) {
  const label = plateLabel(kind, value);
  return h('button', { class: quiet ? 'plate quiet' : 'plate', type: 'button', aria: { label: t('rutinas.tapToChange', what, label.text) }, onclick },
    h('span', { class: label.long ? 'big long' : 'big' }, label.big), label.reps && h('span', { class: 'reps' }, label.reps), h('span', { class: 'unit' }, unit));
}

function setCounter(item, target) {
  const n = (item.cardio ? item.cardio.sets : item.sets).length;
  const step = (d) => target((it) => {
    const sets = it.cardio ? it.cardio.sets : it.sets;
    if (d > 0) sets.push({ ...sets.at(-1) });
    else if (sets.length > 1) sets.pop();
  });
  return h('div', { class: 'count' },
    h('span', {}, t('rutinas.sets')),
    h('button', { type: 'button', aria: { label: t('removeSet') }, disabled: n <= 1, onclick: step(-1) }, '−'),
    h('b', { aria: { live: 'polite' } }, String(n)),
    h('button', { type: 'button', aria: { label: t('addSet') }, onclick: step(1) }, '+'));
}

// ---------- actions ----------
async function rename(app, routine, input) {
  const name = input.value.trim();
  if (!name) { input.value = routine.name; return toast(t('rutinas.needsName')); }
  if (name === current(app, routine).name) return;
  await save(app, { ...current(app, routine), name });
  const hasSessions = app.liveSessions().some((s) => s.routineId === routine.id);
  toast(hasSessions ? t('rutinas.nameSavedPast') : t('rutinas.nameSaved'));
}

async function addItem(app, routine, redraw) {
  const id = await pickExercise(app, { exclude: new Set(routine.items.map((it) => it.exercise)) });
  const exercise = id && app.exerciseById(id);
  if (!exercise) return;
  const now = current(app, routine);
  await save(app, { ...now, items: [...now.items, defaultItem(exercise, app.liveSessions())] });
  redraw();
  toast(t('rutinas.added', exercise.name, now.name));
}

async function removeItem(app, routine, i, name, redraw) {
  const before = current(app, routine);
  const removed = before.items[i];
  await save(app, { ...before, items: before.items.filter((_, k) => k !== i) });
  redraw();
  toast(t('rutinas.removed', name, before.name), {
    label: t('undo'),
    run: async () => {
      const now = current(app, routine);
      if (!now) return;
      const items = [...now.items];
      items.splice(Math.min(i, items.length), 0, removed);
      await save(app, { ...now, items });
      redraw();
    },
  });
}

async function deleteRoutine(app, routine) {
  if (app.liveRoutines().length === 1) return toast(t('rutinas.keepOne'));
  const answer = await openDialog(t('rutinas.deleteQ', routine.name), [
    h('p', {}, t('rutinas.deleteText')),
    h('div', { class: 'row-actions' }, submitButton('delete', t('rutinas.delete'), 'btn danger'), submitButton('cancel', t('cancel'))),
  ]);
  if (answer !== 'delete') return;
  await save(app, { ...current(app, routine), deleted: true });
  location.hash = '#rutinas';
  toast(t('rutinas.deleted', routine.name));
}

// A drag or an arrow key moved a row: save the new order, then put the focus back on its handle.
async function reorder(root, app, kind, order, movedId) {
  let name, position, total;
  if (kind === 'routines') {
    const byId = new Map(app.liveRoutines().map((r) => [r.id, r]));
    const changed = order.map((id, k) => ({ ...byId.get(id), order: k + 1 })).filter((r) => r.order !== byId.get(r.id).order);
    await app.saveRecords('routines', changed);
    name = byId.get(movedId).name;
  } else {
    const routine = app.routineById(route(root));
    const byExercise = new Map(routine.items.map((it) => [it.exercise, it]));
    await save(app, { ...routine, items: order.map((id) => byExercise.get(id)) });
    name = exerciseName(app, movedId);
  }
  position = order.indexOf(movedId) + 1;
  total = order.length;
  renderRutinas(root, app, route(root));
  root.querySelector(`.sort-row[data-sort-id="${CSS.escape(movedId)}"] .handle`)?.focus({ preventScroll: true });
  announce(t('rutinas.moved', name, position, total));
}
