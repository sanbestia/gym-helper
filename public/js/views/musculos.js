// Volumen, route #musculos (docs/design/screens.md): which muscles the training works, and which ones it misses.
// The body map and the list under it show the same numbers.
import { fill, h, svg } from '../dom.js';
import { localDay, longDate, muscleName, num, setsText } from '../format.js';
import { t } from '../i18n.js';
import { MUSCLES, rotationEntries, sessionEntries, setsPerMuscle } from '../shared/muscles.js';

const VIEWS = ['all', 'routine', 'week'];
const WEEK_DAYS = 7;
const state = { view: 'all', routineId: null, selected: null };
const byName = (a, b) => muscleName(a.id).localeCompare(muscleName(b.id));

// The drawing loads only when Músculos opens (docs/design/stack.md). A failed load is not
// remembered, so a tap on the message loads it again.
let bodyMap = null;
const loadBodyMap = () => (bodyMap ??= import('../body-map.js').catch((error) => { bodyMap = null; throw error; }));

// Map shades: lighter means more sets. The legend says the same in words.
const SHADE = { most: '#f2f2f2', secondary: '#8a8a8a', fewer: '#5a5a5a', none: '#3c3c3c' };
const GREY_FROM = 70, GREY_RANGE = 172;   // 1 set is dark grey (70), the most sets near white (242)
const dayBefore = (day, n) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() - n); return localDay(d); };

export function renderMusculos(root, app) {
  const routines = app.liveRoutines();
  const routine = app.routineById(state.routineId) ?? routines[0];
  const weekStart = dayBefore(app.today(), WEEK_DAYS - 1);
  const entries = state.view === 'week' ? sessionEntries(app.liveSessions(), weekStart)
    : rotationEntries(state.view === 'routine' ? [routine].filter(Boolean) : routines);
  const counts = setsPerMuscle(entries, app.exercisesById());
  const redraw = () => renderMusculos(root, app);
  const choose = (change) => { Object.assign(state, change, { selected: null }); redraw(); };

  const tabs = h('div', { class: 'seg', role: 'group', aria: { label: t('mus.view') } },
    VIEWS.map((key) => h('button', { type: 'button', aria: { pressed: state.view === key }, onclick: () => choose({ view: key }) }, t(`mus.${key}`))));
  const empty = (text, link) => fill(root, tabs, h('div', { class: 'empty' }, h('p', {}, text), link));

  if (state.view !== 'week' && !routines.length) return empty(t('mus.noRoutines'), h('a', { class: 'btn', href: '#rutinas' }, t('goRoutines')));
  if (state.view === 'week' && !entries.length) return empty(t('mus.noWeek', longDate(weekStart)), null);

  const info = h('div', { id: 'mus-info', aria: { live: 'polite' } }, state.selected && muscleInfo(app, state.selected, counts, lowFlag(app)));
  const select = (id) => {
    state.selected = id;
    fill(info, muscleInfo(app, id, counts, lowFlag(app)));
    root.querySelectorAll('.bodies .m').forEach((g) => g.classList.toggle('sel', g.dataset.muscle === id));
  };

  fill(root, tabs,
    state.view === 'all' && allHeader(app, counts),
    state.view === 'week' && h('p', { class: 'muted' }, t('mus.weekHelp', longDate(weekStart))),
    state.view === 'routine' && h('div', { class: 'chips', role: 'group', aria: { label: t('mus.routineChips') } },
      routines.map((r) => h('button', { type: 'button', aria: { pressed: r.id === routine.id }, onclick: () => choose({ routineId: r.id }) }, r.name))),
    bodyFigures(counts, select),
    legend(),
    info,
    state.view === 'routine' ? routineList(routine, counts, select) : countList(app, counts, select));
}

// The two figures appear at once (the viewBox gives their size); their shapes come with the drawing.
function bodyFigures(counts, select) {
  const box = h('div', { class: 'bodies' });
  const shadeOf = shades(counts);
  const draw = () => loadBodyMap().then(({ BODY_VIEWBOX, BODY_VIEWS }) => {
    fill(box, BODY_VIEWS.map((view) => h('figure', {},
      svg('svg', { viewBox: BODY_VIEWBOX, role: 'group', aria: { label: t('mus.bodyMap', t(`mus.${view.key}`).toLowerCase()) } },
        svg('g', { class: 'body', aria: { hidden: true } }, view.outline.map(shape)),
        view.muscles.map(([id, shapes]) => muscleShape(id, shapes, counts, shadeOf, select))),
      h('figcaption', {}, t(`mus.${view.key}`)))));
  }, () => fill(box, h('button', { class: 'btn', type: 'button', onclick: draw }, t('mus.mapFailed'))));
  draw();
  return box;
}

const shape = ([tag, attrs]) => svg(tag, attrs);

function muscleShape(id, shapes, { sets }, shadeOf, select) {
  const pick = (event) => {
    if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    select(id);
  };
  return svg('g', {
    class: state.selected === id ? 'm sel' : 'm', role: 'button', tabindex: 0, data: { muscle: id },
    aria: { label: `${muscleName(id)}: ${setsText(sets[id] ?? 0)}` }, onclick: pick, onkeydown: pick,
  }, shapes.map(([tag, attrs]) => svg(tag, { ...attrs, style: { fill: shadeOf(id) } })));
}

function shades({ sets, users }) {
  if (state.view === 'routine') {
    return (id) => (users[id]?.some((u) => u.role === 'principal') ? SHADE.most : users[id] ? SHADE.secondary : SHADE.none);
  }
  const max = Math.max(1, ...Object.values(sets));
  return (id) => {
    const value = sets[id] ?? 0;
    if (!value) return SHADE.none;
    const grey = Math.round(GREY_FROM + (value / max) * GREY_RANGE);
    return `rgb(${grey}, ${grey}, ${grey})`;
  };
}

function legend() {
  const swatch = (color, text) => h('span', {}, h('span', { class: 'sw', style: { background: color } }), text);
  return h('p', { class: 'legend' }, state.view === 'routine'
    ? [swatch(SHADE.most, t('principal')), swatch(SHADE.secondary, t('secondary')), swatch(SHADE.none, t('mus.notWorked'))]
    : [swatch(SHADE.most, t('mus.moreSets')), swatch(SHADE.fewer, t('mus.fewerSets')), swatch(SHADE.none, t('mus.noneSets'))]);
}

const lowFlag = (app) => (sets) => {
  if (!sets) return { cls: 'none', text: t('mus.flagNone') };
  if (sets < app.lowSets()) return { cls: 'low', text: t('mus.flagLow') };
  return null;
};

function allHeader(app, { sets }) {
  const none = MUSCLES.filter((m) => !sets[m.id]);
  const low = MUSCLES.filter((m) => sets[m.id] && sets[m.id] < app.lowSets());
  return [
    h('p', { class: 'muted' }, t('mus.allHelp')),
    h('div', { class: none.length || low.length ? 'status warnbox' : 'status' },
      h('p', {},
        h('b', {}, none.length ? t('mus.countNone', none.length) : t('mus.noneWithout')),
        low.length > 0 && [' · ', h('b', {}, t('mus.countLow', low.length)), t('mus.lowLimit', app.lowSets())], '.'),
      none.length > 0 && h('p', { class: 'muted' }, t('mus.listNone', none.map((m) => muscleName(m.id)).join(', '))),
      low.length > 0 && h('p', { class: 'muted' }, t('mus.listLow', low.map((m) => muscleName(m.id)).join(', '))),
      h('p', { class: 'muted' }, t('mus.limitInAjustes'))),
  ];
}

// The rotation view goes from fewest to most sets, so the gaps come first; the week, from most.
function countList(app, { sets }, select) {
  const fewestFirst = state.view === 'all';
  const order = [...MUSCLES].sort((a, b) => (fewestFirst ? 1 : -1) * ((sets[a.id] ?? 0) - (sets[b.id] ?? 0)));
  const max = Math.max(1, ...Object.values(sets));
  const flagOf = lowFlag(app);
  return [
    h('h2', {}, fewestFirst ? t('mus.perMuscleFewest') : t('mus.perMuscle')),
    h('ul', { class: 'list' }, order.map((m) => {
      const value = sets[m.id] ?? 0, flag = fewestFirst ? flagOf(value) : null;
      return h('li', {}, h('button', { class: 'item block', type: 'button', onclick: () => select(m.id) },
        h('span', { class: 'mus-row' }, h('span', { class: 't' }, muscleName(m.id)), flag && h('span', { class: `badge ${flag.cls}` }, `! ${flag.text}`), h('span', { class: 'v' }, num(value))),
        h('span', { class: 'bar', aria: { hidden: true } }, h('i', { style: { width: `${(value / max) * 100}%` } }))));
    })),
  ];
}

function routineList(routine, { sets, users }, select) {
  const isMain = (id) => users[id]?.some((u) => u.role === 'principal');
  const roleOf = (id) => (isMain(id) ? t('principal') : t('secondary'));
  const worked = MUSCLES.filter((m) => users[m.id])
    .sort((a, b) => (isMain(a.id) === isMain(b.id) ? byName(a, b) : isMain(a.id) ? -1 : 1));
  return [
    h('h2', {}, routine.name),
    h('ul', { class: 'list' }, worked.map((m) => h('li', {}, h('button', { class: 'item', type: 'button', onclick: () => select(m.id) },
      h('span', { class: 'grow' }, h('span', { class: 't' }, muscleName(m.id))),
      h('span', { class: 's' }, `${roleOf(m.id)} · ${setsText(sets[m.id] ?? 0)}`))))),
  ];
}

function muscleInfo(app, id, { sets, users }, flagOf) {
  const value = sets[id] ?? 0, flag = state.view === 'all' ? flagOf(value) : null, list = users[id] ?? [];
  const where = (u) => (state.view === 'week' ? t('mus.whereWeek', u.sets, longDate(u.where)) : t('mus.whereRoutine', u.where, u.sets));
  return h('div', { class: 'info' },
    h('h2', { class: 'h-card' }, muscleName(id)),
    h('p', {}, setsText(value), flag && [' · ', h('b', {}, flag.text)]),
    list.length
      ? [h('p', { class: 'muted' }, t('mus.workedBy')), h('ul', { class: 'plain' }, list.map((u) => h('li', {},
        h('b', {}, app.exerciseById(u.exercise)?.name ?? u.exercise), h('span', { class: 'muted' }, ` · ${t('role', u.role)} · ${where(u)}`))))]
      : h('p', { class: 'muted' }, t('mus.noExercise')));
}
