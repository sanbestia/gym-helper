// Evolución (docs/design/screens.md): how each exercise changed, and how exercises compare.
import { drawChart } from '../chart.js';
import { fill, h } from '../dom.js';
import { changeWords, exercisePoints, inPeriod, measuresFor, PERIODS, breaks } from '../evolution.js';
import { fold, longDate, num, plural, shortValue } from '../format.js';

const state = { filter: 'routines', period: PERIODS[0], query: '', measure: 0, selected: null, exerciseId: null };
let removeChart = null;

const withUnit = (value, unit) => `${num(value)} ${unit}`;

export function renderEvolucion(root, app, exerciseId) {
  removeChart?.();
  removeChart = null;
  if (exerciseId !== state.exerciseId) Object.assign(state, { exerciseId, measure: 0, selected: null });
  const exercise = exerciseId && app.exerciseById(exerciseId);
  if (exercise) return detail(root, app, exercise);
  if (!app.liveSessions().length) {
    return fill(root, h('div', { class: 'empty' },
      h('p', {}, 'Todavía no hay sesiones. El gráfico de un ejercicio aparece cuando registrás sus series.'),
      h('a', { class: 'btn primary', href: '#nueva' }, 'Ir a Nueva sesión')));
  }
  list(root, app);
}

const routinesWith = (app, id) => app.liveRoutines().filter((r) => r.items.some((it) => it.exercise === id));
const redraw = (root, app) => renderEvolucion(root, app, state.exerciseId);

function periodButtons(root, app) {
  return h('div', { class: 'periods', role: 'group', aria: { label: 'Período' } },
    PERIODS.map((p) => h('button', { type: 'button', aria: { pressed: state.period === p },
      onclick: () => { Object.assign(state, { period: p, selected: null }); redraw(root, app); } }, p.label)));
}

function list(root, app) {
  const search = h('input', { id: 'evo-q', type: 'search', autocomplete: 'off', value: state.query });
  const rows = h('div', {});
  const chips = [['routines', 'En rutinas'], ['all', 'Todos'], ...app.liveRoutines().map((r) => [r.id, r.name])];
  const showRows = () => fill(rows, exerciseRows(app));
  search.oninput = () => { state.query = search.value; showRows(); };
  fill(root,
    h('div', { class: 'field' }, h('label', { for: 'evo-q' }, 'Buscar ejercicio'), search),
    h('div', { class: 'chips', role: 'group', aria: { label: 'Mostrar' } },
      chips.map(([key, label]) => h('button', { type: 'button', aria: { pressed: state.filter === key },
        onclick: () => { state.filter = key; redraw(root, app); } }, label))),
    periodButtons(root, app),
    h('p', { class: 'muted' }, 'Cada fila: el último valor y el cambio en el período elegido. El mismo período para todos, así se comparan.'),
    rows);
  showRows();
}

function exerciseRows(app) {
  const query = fold(state.query.trim());
  const sessions = app.liveSessions();
  const rows = app.data.exercises
    .map((exercise) => ({ exercise, points: exercisePoints(exercise.id, sessions), routines: routinesWith(app, exercise.id) }))
    .filter(({ exercise, points, routines }) => (points.length || routines.length)
      && (!query || [exercise.name, ...(exercise.sheetNames ?? [])].some((n) => fold(n).includes(query)))
      && (state.filter === 'all' || (state.filter === 'routines' ? routines.length : routines.some((r) => r.id === state.filter))))
    .sort((a, b) => (b.points.at(-1)?.date ?? '').localeCompare(a.points.at(-1)?.date ?? '') || a.exercise.name.localeCompare(b.exercise.name));
  const inRoutines = rows.filter((r) => r.routines.length), outside = rows.filter((r) => !r.routines.length);
  if (!rows.length) return h('p', { class: 'muted' }, 'Ningún ejercicio coincide con la búsqueda.');
  return [
    inRoutines.length > 0 && [h('h2', {}, `En tus rutinas (${inRoutines.length})`), h('ul', { class: 'list' }, inRoutines.map((r) => exerciseRow(app, r)))],
    outside.length > 0 && [h('h2', {}, `Fuera de las rutinas (${outside.length})`), h('ul', { class: 'list' }, outside.map((r) => exerciseRow(app, r)))],
  ];
}

function exerciseRow(app, { exercise, points, routines }) {
  const measure = measuresFor(exercise.kind)[0];
  const shown = inPeriod(points, state.period, app.today()).map((p) => measure.of(p.sets));
  const last = points.at(-1);
  const right = shown.length
    ? [h('span', { class: 'v' }, withUnit(shown.at(-1), measure.unit)),
      h('span', { class: 's' }, shown.length > 1 ? changeWords(shown[0], shown.at(-1), measure.unit, state.period.words, num) : '1 sesión')]
    : h('span', { class: 's' }, last ? `Sin sesiones ${state.period.words}` : 'Nunca registrado');
  const where = routines.length ? routines.map((r) => r.name).join(' · ') : 'Fuera de las rutinas';
  return h('li', {}, h('a', { class: 'item', href: `#evolucion/${encodeURIComponent(exercise.id)}` },
    h('span', { class: 'grow' }, h('span', { class: 't' }, exercise.name),
      h('span', { class: 's' }, `${where}${last ? ` · última vez ${longDate(last.date)}` : ''}`)),
    h('span', { class: 'right' }, right)));
}

function detail(root, app, exercise) {
  const measures = measuresFor(exercise.kind);
  const measure = measures[Math.min(state.measure, measures.length - 1)];
  const points = inPeriod(exercisePoints(exercise.id, app.liveSessions()), state.period, app.today())
    .map((p) => ({ ...p, value: measure.of(p.sets) }));
  const routines = routinesWith(app, exercise.id);
  const sheetName = exercise.sheetNames?.find((n) => n.trim() !== exercise.name);
  const facts = [routines.length ? `En: ${routines.map((r) => r.name).join(', ')}` : 'Fuera de las rutinas',
    sheetName && `En el Excel: ${sheetName.trim()}`, exercise.means && `Peso: ${exercise.means}`].filter(Boolean);

  const parts = [
    h('a', { class: 'btn back', href: '#evolucion' }, 'Volver a la lista'),
    h('p', { class: 'day-name' }, exercise.name),
    h('p', { class: 'muted' }, facts.join(' · ')),
    measures.length > 1 && h('div', { class: 'seg two', role: 'group', aria: { label: 'Medida' } },
      measures.map((m, k) => h('button', { type: 'button', aria: { pressed: m === measure },
        onclick: () => { state.measure = k; redraw(root, app); } }, m.name))),
    periodButtons(root, app),
  ];
  if (!points.length) {
    parts.push(h('div', { class: 'chart' }, h('p', { class: 'muted' }, `No hay sesiones de este ejercicio ${state.period.words}. Elegí un período más largo.`)));
    return fill(root, parts);
  }
  const first = points[0], last = points.at(-1);
  const box = h('div', { class: 'chart-box', role: 'img', aria: { label: chartLabel(exercise, measure, points) } });
  const pointInfo = h('div', { id: 'evo-point', aria: { live: 'polite' } }, selectedInfo(exercise, points));
  parts.push(
    h('p', { class: 'summary' }, points.length > 1
      ? ['Al inicio: ', h('b', {}, withUnit(first.value, measure.unit)), ` (${longDate(first.date)}) · Ahora: `, h('b', {}, withUnit(last.value, measure.unit)),
        ` (${longDate(last.date)}) · `, h('b', {}, changeWords(first.value, last.value, measure.unit, '', num)), percent(first.value, last.value)]
      : ['Una sola sesión: ', h('b', {}, withUnit(last.value, measure.unit)), ` (${longDate(last.date)})`]),
    h('div', { class: 'chart' },
      h('p', { class: 'chart-t' }, `${measure.name} de cada sesión (${measure.unit})`),
      box,
      breaks(points).length > 0 && h('p', { class: 'muted legend-line' }, 'Línea punteada: más de 3 semanas sin hacer este ejercicio.'),
      h('p', { class: 'muted legend-line' }, 'Tocá el gráfico para ver la sesión más cercana.'),
      pointInfo),
    h('h2', {}, `Sesiones del período (${points.length})`),
    h('ul', { class: 'list' }, [...points].reverse().map((p) => h('li', { class: 'item' },
      h('span', { class: 'grow' }, h('span', { class: 't' }, longDate(p.date)),
        h('span', { class: 's' }, `${p.routineName} · ${p.sets.map((s) => shortValue(exercise.kind, s)).join(' · ')}`)),
      h('span', { class: 'v' }, withUnit(p.value, measure.unit))))));
  fill(root, parts);
  drawChart(box, points, {
    unit: measure.unit, today: app.today(), spanDays: state.period.days, selected: state.selected,
    onPick: (k) => { state.selected = k; redraw(root, app); },
  }).then((remove) => { removeChart = remove; });
}

const percent = (from, to) => (from ? ` (${to >= from ? '+' : '−'}${num(Math.abs(Math.round(((to - from) / from) * 100)))} %)` : '');

function chartLabel(exercise, measure, points) {
  const first = points[0], last = points.at(-1);
  const range = points.length > 1
    ? `de ${withUnit(first.value, measure.unit)} (${longDate(first.date)}) a ${withUnit(last.value, measure.unit)} (${longDate(last.date)})`
    : `${withUnit(last.value, measure.unit)} (${longDate(last.date)})`;
  return `${measure.name} de ${exercise.name}: ${range}, ${plural(points.length, 'sesión', 'sesiones')}.`;
}

function selectedInfo(exercise, points) {
  const p = points[state.selected];
  if (!p) return null;
  return h('div', { class: 'info' }, h('b', {}, longDate(p.date)), ` · ${p.routineName}`, h('br'),
    p.sets.map((s) => shortValue(exercise.kind, s)).join(' · '));
}
