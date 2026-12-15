// The exercise sheet (docs/design/screens.md, "Exercise sheet"): what an exercise works and how
// to do it. It shows no weights: those change only in Nueva sesión and the routine editor.
import { fill, h, openDialog, submitButton, svg } from './dom.js';
import { muscleName } from './format.js';
import { language, t } from './i18n.js';
import { SHADE } from './muscle-shades.js';

// The steps load for one language, the first time a sheet opens. A failed load is not
// remembered, so a tap on the message loads them again.
const howTo = new Map();
function loadHowTo(lang) {
  if (!howTo.has(lang)) {
    howTo.set(lang, import(`./how-to/${lang}.js`).then((m) => m.default, (error) => { howTo.delete(lang); throw error; }));
  }
  return howTo.get(lang);
}

// Resolves to 'edit' when the user asks to edit the exercise (only with `canEdit`).
export async function showExerciseInfo(app, exerciseId, { canEdit = false } = {}) {
  const exercise = app.exerciseById(exerciseId);
  if (!exercise) return '';
  const { p: main, s: secondary } = exercise.muscles;
  return openDialog(exercise.name, [
    h('p', { class: 'muted' }, t(`kind.${exercise.kind}`)),
    bodyMap(main, secondary),
    h('p', { class: 'legend' }, swatch(SHADE.most, t('principal')), swatch(SHADE.secondary, t('secondary'))),
    muscleLine(t('form.main'), main),
    muscleLine(t('form.secondary'), secondary),
    h('h3', {}, t('info.howTo')),
    exercise.builtIn ? steps(exercise.id) : h('p', { class: 'muted' }, t('info.ownSteps')),
    h('div', { class: 'row-actions' },
      canEdit && submitButton('edit', t('rutinas.editExercise')),
      submitButton('close', t('close'), 'btn primary')),
  ]);
}

// A tappable exercise name that opens the sheet. A name with no exercise behind it stays text.
export function exerciseNameButton(app, exerciseId, text) {
  if (!app.exerciseById(exerciseId)) return text;
  return h('button', { class: 'name-link', type: 'button', onclick: () => showExerciseInfo(app, exerciseId) }, text);
}

const swatch = (color, text) => h('span', {}, h('span', { class: 'sw', style: { background: color } }), text);

const muscleLine = (label, ids) => h('p', { class: 'info-line' }, h('b', {}, `${label}: `),
  ids.length ? ids.map(muscleName).join(', ') : t('form.noMuscles'));

function steps(exerciseId) {
  const box = h('div', {});
  const draw = () => loadHowTo(language()).then(
    (table) => fill(box, h('ol', { class: 'steps' }, (table[exerciseId] ?? []).map((step) => h('li', {}, step)))),
    () => fill(box, h('button', { class: 'btn', type: 'button', onclick: draw }, t('info.stepsFailed'))));
  draw();
  return box;
}

// The same drawing as Volumen, smaller and not tappable: main muscles light, secondary grey.
function bodyMap(main, secondary) {
  const box = h('div', { class: 'bodies small' });
  const shadeOf = (id) => (main.includes(id) ? SHADE.most : secondary.includes(id) ? SHADE.secondary : SHADE.none);
  const shape = ([tag, attrs]) => svg(tag, attrs);
  const draw = () => import('./body-map.js').then(({ BODY_VIEWBOX, BODY_VIEWS }) => fill(box, BODY_VIEWS.map((view) => h('figure', {},
    svg('svg', { viewBox: BODY_VIEWBOX, role: 'img', aria: { label: t('mus.bodyMap', t(`mus.${view.key}`).toLowerCase()) } },
      svg('g', { class: 'body' }, view.outline.map(shape)),
      view.muscles.map(([id, shapes]) => svg('g', { class: 'm' }, shapes.map(([tag, attrs]) => svg(tag, { ...attrs, style: { fill: shadeOf(id) } }))))),
    h('figcaption', {}, t(`mus.${view.key}`))))),
  () => fill(box, h('button', { class: 'btn', type: 'button', onclick: draw }, t('mus.mapFailed'))));
  draw();
  return box;
}
