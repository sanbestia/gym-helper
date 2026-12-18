// Evolución (docs/design/screens.md): how each exercise changed, and how exercises compare.
import { loadAllNames, searchNames } from '../catalog.js';
import { drawChart } from '../chart.js';
import { fill, h } from '../dom.js';
import { changeWords, exercisePoints, inPeriod, measuresFor, PERIODS, breaks } from '../evolution.js';
import { clock, fold, longDate, meansText, num, shortValue } from '../format.js';
import { t } from '../i18n.js';

const state = { filter: 'routines', period: PERIODS[0], query: '', measure: 0, selected: null, exerciseId: null };
let removeChart = null;

const withUnit = (value, measure) => (measure.clock ? clock(value) : `${num(value)} ${measure.unit}`);
// The change between two values: a time measure shows it as minutes and seconds, with no unit.
const change = (first, last, measure, words) => changeWords(first, last, measure.clock ? '' : measure.unit, words, measure.clock ? clock : num);
const periodWords = () => t(`periodWords.${state.period.key}`);
const measureName = (measure) => t(`measure.${measure.key}`);

export function renderEvolucion(root, app, exerciseId) {
  removeChart?.();
  removeChart = null;
  if (exerciseId !== state.exerciseId) Object.assign(state, { exerciseId, measure: 0, selected: null });
  const exercise = exerciseId && app.exerciseById(exerciseId);
  if (exercise) return detail(root, app, exercise);
  if (!app.liveSessions().length) {
    return fill(root, h('div', { class: 'empty' },
      h('p', {}, t('evo.empty')),
      h('a', { class: 'btn primary', href: '#nueva' }, t('goNueva'))));
  }
  list(root, app);
}

const routinesWith = (app, id) => app.liveRoutines().filter((r) => r.items.some((it) => it.exercise === id));
const redraw = (root, app) => renderEvolucion(root, app, state.exerciseId);

function periodButtons(root, app) {
  return h('div', { class: 'periods', role: 'group', aria: { label: t('evo.period') } },
    PERIODS.map((p) => h('button', { type: 'button', aria: { pressed: state.period === p },
      onclick: () => { Object.assign(state, { period: p, selected: null }); redraw(root, app); } }, t(`period.${p.key}`))));
}

function list(root, app) {
  const search = h('input', { id: 'evo-q', type: 'search', autocomplete: 'off', value: state.query });
  const rows = h('div', {});
  const chips = [['routines', t('evo.inRoutines')], ['all', t('evo.all')], ...app.liveRoutines().map((r) => [r.id, r.name])];
  const showRows = () => fill(rows, exerciseRows(app));
  search.oninput = () => { state.query = search.value; showRows(); };
  // A failed load leaves the search on the names of the current language.
  loadAllNames().then(() => { if (state.query.trim()) showRows(); }, () => {});
  fill(root,
    h('div', { class: 'field' }, h('label', { for: 'evo-q' }, t('evo.search')), search),
    h('div', { class: 'chips', role: 'group', aria: { label: t('evo.show') } },
      chips.map(([key, label]) => h('button', { type: 'button', aria: { pressed: state.filter === key },
        onclick: () => { state.filter = key; redraw(root, app); } }, label))),
    periodButtons(root, app),
    h('p', { class: 'muted' }, t('evo.help')),
    rows);
  showRows();
}

function exerciseRows(app) {
  const query = fold(state.query.trim());
  const sessions = app.liveSessions();
  const rows = app.exercises()
    .map((exercise) => ({ exercise, points: exercisePoints(exercise.id, sessions), routines: routinesWith(app, exercise.id) }))
    .filter(({ exercise, points, routines }) => (points.length || routines.length)
      && (!query || searchNames(exercise).some((n) => fold(n).includes(query)))
      && (state.filter === 'all' || (state.filter === 'routines' ? routines.length : routines.some((r) => r.id === state.filter))))
    .sort((a, b) => (b.points.at(-1)?.date ?? '').localeCompare(a.points.at(-1)?.date ?? '') || a.exercise.name.localeCompare(b.exercise.name));
  const inRoutines = rows.filter((r) => r.routines.length), outside = rows.filter((r) => !r.routines.length);
  if (!rows.length) return h('p', { class: 'muted' }, t('evo.noMatch'));
  return [
    inRoutines.length > 0 && [h('h2', {}, t('evo.inYourRoutines', inRoutines.length)), h('ul', { class: 'list' }, inRoutines.map((r) => exerciseRow(app, r)))],
    outside.length > 0 && [h('h2', {}, t('evo.outside', outside.length)), h('ul', { class: 'list' }, outside.map((r) => exerciseRow(app, r)))],
  ];
}

function exerciseRow(app, { exercise, points, routines }) {
  const measure = measuresFor(exercise.kind)[0];
  const shown = inPeriod(points, state.period, app.today()).map((p) => measure.of(p.sets));
  const last = points.at(-1);
  const right = shown.length
    ? [h('span', { class: 'v' }, withUnit(shown.at(-1), measure)),
      h('span', { class: 's' }, shown.length > 1 ? change(shown[0], shown.at(-1), measure, periodWords()) : t('evo.oneSession'))]
    : h('span', { class: 's' }, last ? t('evo.noSessions', periodWords()) : t('evo.never'));
  const where = routines.length ? routines.map((r) => r.name).join(' · ') : t('evo.outsideRoutines');
  return h('li', {}, h('a', { class: 'item', href: `#evolucion/${encodeURIComponent(exercise.id)}` },
    h('span', { class: 'grow' }, h('span', { class: 't' }, exercise.name),
      h('span', { class: 's' }, `${where}${last ? t('evo.lastTime', longDate(last.date)) : ''}`)),
    h('span', { class: 'right' }, right)));
}

function detail(root, app, exercise) {
  const measures = measuresFor(exercise.kind);
  const measure = measures[Math.min(state.measure, measures.length - 1)];
  const points = inPeriod(exercisePoints(exercise.id, app.liveSessions()), state.period, app.today())
    .map((p) => ({ ...p, value: measure.of(p.sets) }));
  const routines = routinesWith(app, exercise.id);
  const sheetName = exercise.sheetNames?.find((n) => n.trim() !== exercise.name);
  const facts = [routines.length ? t('evo.in', routines.map((r) => r.name).join(', ')) : t('evo.outsideRoutines'),
    sheetName && t('evo.inExcel', sheetName.trim()), exercise.means && t('nueva.weightMeans', meansText(exercise.means))].filter(Boolean);

  const parts = [
    h('a', { class: 'btn back', href: '#evolucion' }, t('evo.backToList')),
    h('p', { class: 'day-name' }, exercise.name),
    h('p', { class: 'muted' }, facts.join(' · ')),
    measures.length > 1 && h('div', { class: 'seg two', role: 'group', aria: { label: t('evo.measure') } },
      measures.map((m, k) => h('button', { type: 'button', aria: { pressed: m === measure },
        onclick: () => { state.measure = k; redraw(root, app); } }, measureName(m)))),
    periodButtons(root, app),
  ];
  if (!points.length) {
    parts.push(h('div', { class: 'chart' }, h('p', { class: 'muted' }, t('evo.nothingInPeriod', periodWords()))));
    return fill(root, parts);
  }
  const first = points[0], last = points.at(-1);
  const box = h('div', { class: 'chart-box', role: 'img', aria: { label: chartLabel(exercise, measure, points) } });
  const pointInfo = h('div', { id: 'evo-point', aria: { live: 'polite' } }, selectedInfo(exercise, points));
  parts.push(
    h('p', { class: 'summary' }, points.length > 1
      ? [t('evo.atStart'), h('b', {}, withUnit(first.value, measure)), t('evo.now', longDate(first.date)), h('b', {}, withUnit(last.value, measure)),
        ` (${longDate(last.date)}) · `, h('b', {}, change(first.value, last.value, measure, '')), percent(first.value, last.value)]
      : [t('evo.onlyOne'), h('b', {}, withUnit(last.value, measure)), ` (${longDate(last.date)})`]),
    h('div', { class: 'chart' },
      h('p', { class: 'chart-t' }, t('evo.chartTitle', measureName(measure), measure.unit)),
      box,
      breaks(points).length > 0 && h('p', { class: 'muted legend-line' }, t('evo.dashed')),
      h('p', { class: 'muted legend-line' }, t('evo.tapChart')),
      pointInfo),
    h('h2', {}, t('evo.periodSessions', points.length)),
    h('ul', { class: 'list' }, [...points].reverse().map((p) => h('li', { class: 'item' },
      h('span', { class: 'grow' }, h('span', { class: 't' }, longDate(p.date)),
        h('span', { class: 's' }, `${p.routineName} · ${p.sets.map((s) => shortValue(exercise.kind, s)).join(' · ')}`)),
      h('span', { class: 'v' }, withUnit(p.value, measure))))));
  fill(root, parts);
  drawChart(box, points, {
    format: (value) => withUnit(value, measure), today: app.today(), spanDays: state.period.days, selected: state.selected,
    onPick: (k) => { state.selected = k; redraw(root, app); },
  }).then((remove) => { removeChart = remove; },
    () => {
      box.removeAttribute('role');   // a button inside role="img" would be hidden from screen readers
      fill(box, h('button', { class: 'btn', type: 'button', onclick: () => redraw(root, app) }, t('evo.chartFailed')));
    });
}

const percent = (from, to) => (from ? ` (${to >= from ? '+' : '−'}${num(Math.abs(Math.round(((to - from) / from) * 100)))} %)` : '');

function chartLabel(exercise, measure, points) {
  const first = points[0], last = points.at(-1);
  const range = points.length > 1
    ? t('evo.range', withUnit(first.value, measure), longDate(first.date), withUnit(last.value, measure), longDate(last.date))
    : `${withUnit(last.value, measure)} (${longDate(last.date)})`;
  return t('evo.chartLabel', measureName(measure), exercise.name, range, points.length);
}

function selectedInfo(exercise, points) {
  const p = points[state.selected];
  if (!p) return null;
  return h('div', { class: 'info' }, h('b', {}, longDate(p.date)), ` · ${p.routineName}`, h('br'),
    p.sets.map((s) => shortValue(exercise.kind, s)).join(' · '));
}
