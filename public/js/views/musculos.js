// Músculos (docs/design/screens.md): which muscles the training works, and which ones it misses.
// The body map waits for the owner's choice of drawing; the lists carry the same numbers.
import { fill, h } from '../dom.js';
import { localDay, longDate, num, plural, setsText } from '../format.js';
import { MUSCLES, rotationEntries, sessionEntries, setsPerMuscle } from '../shared/muscles.js';

const VIEWS = [['all', 'Todas las rutinas'], ['routine', 'Por rutina'], ['week', 'Últimos 7 días']];
const WEEK_DAYS = 7;
const state = { view: 'all', routineId: null, selected: null };

const nameOf = (id) => MUSCLES.find((m) => m.id === id)?.name ?? id;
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

  const tabs = h('div', { class: 'seg', role: 'group', aria: { label: 'Vista' } },
    VIEWS.map(([key, label]) => h('button', { type: 'button', aria: { pressed: state.view === key }, onclick: () => choose({ view: key }) }, label)));
  const empty = (text, link) => fill(root, tabs, h('div', { class: 'empty' }, h('p', {}, text), link));

  if (state.view !== 'week' && !routines.length) return empty('Todavía no tenés rutinas, así que no hay series para contar.', h('a', { class: 'btn', href: '#rutinas' }, 'Ir a Rutinas'));
  if (state.view === 'week' && !entries.length) return empty(`No hay sesiones del ${longDate(weekStart)} a hoy.`, null);

  const info = h('div', { id: 'mus-info', aria: { live: 'polite' } }, state.selected && muscleInfo(app, state.selected, counts, lowFlag(app)));
  const select = (id) => { state.selected = id; fill(info, muscleInfo(app, id, counts, lowFlag(app))); };

  fill(root, tabs,
    state.view === 'all' && allHeader(app, counts),
    state.view === 'week' && h('p', { class: 'muted' }, `Series de tu historial del ${longDate(weekStart)} a hoy. Principal = 1 serie, secundario = 0,5. El cardio no cuenta.`),
    state.view === 'routine' && h('div', { class: 'chips', role: 'group', aria: { label: 'Rutina' } },
      routines.map((r) => h('button', { type: 'button', aria: { pressed: r.id === routine.id }, onclick: () => choose({ routineId: r.id }) }, r.name))),
    info,
    state.view === 'routine' ? routineList(routine, counts, select) : countList(app, counts, select));
}

const lowFlag = (app) => (sets) => {
  if (!sets) return { cls: 'none', text: 'Sin trabajo' };
  if (sets < app.lowSets()) return { cls: 'low', text: 'Poco' };
  return null;
};

function allHeader(app, { sets }) {
  const none = MUSCLES.filter((m) => !sets[m.id]);
  const low = MUSCLES.filter((m) => sets[m.id] && sets[m.id] < app.lowSets());
  return [
    h('p', { class: 'muted' }, 'Series por músculo en una rotación completa (todas las rutinas una vez). Principal = 1 serie, secundario = 0,5. El cardio no cuenta.'),
    h('div', { class: none.length || low.length ? 'status warnbox' : 'status' },
      h('p', {},
        h('b', {}, none.length ? plural(none.length, 'músculo sin trabajo', 'músculos sin trabajo') : 'Ningún músculo sin trabajo'),
        low.length > 0 && [' · ', h('b', {}, `${plural(low.length, 'músculo', 'músculos')} con poco`), ` (menos de ${app.lowSets()} series)`], '.'),
      none.length > 0 && h('p', { class: 'muted' }, `Sin trabajo: ${none.map((m) => m.name).join(', ')}.`),
      low.length > 0 && h('p', { class: 'muted' }, `Con poco: ${low.map((m) => m.name).join(', ')}.`),
      h('p', { class: 'muted' }, 'El límite se cambia en Ajustes.')),
  ];
}

// The rotation view goes from fewest to most sets, so the gaps come first; the week, from most.
function countList(app, { sets }, select) {
  const fewestFirst = state.view === 'all';
  const order = [...MUSCLES].sort((a, b) => (fewestFirst ? 1 : -1) * ((sets[a.id] ?? 0) - (sets[b.id] ?? 0)));
  const max = Math.max(1, ...Object.values(sets));
  const flagOf = lowFlag(app);
  return [
    h('h2', {}, fewestFirst ? 'Series por músculo (de menos a más)' : 'Series por músculo'),
    h('ul', { class: 'list' }, order.map((m) => {
      const value = sets[m.id] ?? 0, flag = fewestFirst ? flagOf(value) : null;
      return h('li', {}, h('button', { class: 'item block', type: 'button', onclick: () => select(m.id) },
        h('span', { class: 'mus-row' }, h('span', { class: 't' }, m.name), flag && h('span', { class: `badge ${flag.cls}` }, `! ${flag.text}`), h('span', { class: 'v' }, num(value))),
        h('span', { class: 'bar', aria: { hidden: true } }, h('i', { style: { width: `${(value / max) * 100}%` } }))));
    })),
  ];
}

function routineList(routine, { sets, users }, select) {
  const roleOf = (id) => (users[id]?.some((u) => u.role === 'principal') ? 'Principal' : 'Secundario');
  const worked = MUSCLES.filter((m) => users[m.id])
    .sort((a, b) => (roleOf(a.id) === roleOf(b.id) ? a.name.localeCompare(b.name) : roleOf(a.id) === 'Principal' ? -1 : 1));
  return [
    h('h2', {}, routine.name),
    h('ul', { class: 'list' }, worked.map((m) => h('li', {}, h('button', { class: 'item', type: 'button', onclick: () => select(m.id) },
      h('span', { class: 'grow' }, h('span', { class: 't' }, m.name)),
      h('span', { class: 's' }, `${roleOf(m.id)} · ${setsText(sets[m.id] ?? 0)}`))))),
  ];
}

function muscleInfo(app, id, { sets, users }, flagOf) {
  const value = sets[id] ?? 0, flag = state.view === 'all' ? flagOf(value) : null, list = users[id] ?? [];
  const where = (u) => (state.view === 'week' ? `${plural(u.sets, 'serie', 'series')} el ${longDate(u.where)}` : `${u.where}, ${plural(u.sets, 'serie', 'series')}`);
  return h('div', { class: 'info' },
    h('h2', { class: 'h-card' }, nameOf(id)),
    h('p', {}, setsText(value), flag && [' · ', h('b', {}, flag.text)]),
    list.length
      ? [h('p', { class: 'muted' }, 'Lo trabajan:'), h('ul', { class: 'plain' }, list.map((u) => h('li', {},
        h('b', {}, app.exerciseById(u.exercise)?.name ?? u.exercise), h('span', { class: 'muted' }, ` · ${u.role} · ${where(u)}`))))]
      : h('p', { class: 'muted' }, 'Ningún ejercicio lo trabaja.'));
}
