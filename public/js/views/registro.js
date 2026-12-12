// Registro (docs/design/screens.md): see and fix past sessions, like the "Registro" sheet.
import { fill, h, openDialog, submitButton, toast } from '../dom.js';
import { feelName, longDate, monthTitle, plateLabel, plural, shortDate } from '../format.js';
import { askNumbers, fieldsFor } from '../numbers-dialog.js';

const PAGE_SIZE = 40;
const PART_NAMES = { warmup: 'Calentamiento', cooldown: 'Enfriamiento' };
let shown = PAGE_SIZE;

export function renderRegistro(root, app, sessionId) {
  const sessions = newestFirst(app.liveSessions());
  if (!sessions.length) {
    fill(root, h('div', { class: 'empty' },
      h('p', {}, 'Todavía no hay sesiones. Empezá una en Nueva sesión.'),
      h('a', { class: 'btn primary', href: '#nueva' }, 'Ir a Nueva sesión')));
    return;
  }
  const session = sessionId && sessions.find((s) => s.id === sessionId);
  fill(root, session ? detail(app, session) : list(app, sessions));
  if (session) window.scrollTo(0, 0);
}

const newestFirst = (sessions) => [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));

// Cardio is told apart by its sets (km/h), so a session reads right even if its exercise was deleted.
const kindOf = (app, item) => app.exerciseById(item.exercise)?.kind ?? (item.sets[0]?.kmh != null ? 'cardio' : 'kg');

function list(app, sessions) {
  const parts = [];
  let month = null, rows = null;
  for (const session of sessions.slice(0, shown)) {
    const title = monthTitle(session.date);
    if (title !== month) {
      month = title;
      rows = h('ul', { class: 'list' });
      parts.push(h('h2', {}, title), rows);
    }
    rows.append(h('li', {}, h('a', { class: 'item', href: `#registro/${encodeURIComponent(session.id)}` },
      h('span', { class: 'grow' }, h('span', { class: 't' }, session.routineName), h('span', { class: 's' }, summary(app, session))),
      h('span', { class: 's' }, shortDate(session.date)))));
  }
  if (sessions.length > shown) {
    const more = Math.min(PAGE_SIZE, sessions.length - shown);
    parts.push(h('button', { class: 'btn wide gap-top', type: 'button', onclick: () => { shown += PAGE_SIZE; renderRegistro(document.querySelector('#v-registro'), app, null); } },
      `Ver ${plural(more, 'sesión más', 'sesiones más')}`));
  }
  return parts;
}

// "8 ejercicios · 24 series", then the cardio names, only if cardio was done.
function summary(app, session) {
  const strength = session.items.filter((it) => kindOf(app, it) !== 'cardio');
  const cardio = session.items.filter((it) => kindOf(app, it) === 'cardio');
  const sets = strength.reduce((sum, it) => sum + it.sets.length, 0);
  return [plural(strength.length, 'ejercicio', 'ejercicios'), plural(sets, 'serie', 'series'), ...cardio.map((it) => it.name)].join(' · ');
}

function detail(app, session) {
  return [
    h('a', { class: 'btn back', href: '#registro' }, 'Volver al registro'),
    h('p', { class: 'day-name' }, session.routineName),
    h('p', { class: 'muted' }, `${longDate(session.date)} · nombre de la rutina ese día`),
    h('p', { class: 'muted' }, 'Tocá una serie para corregirla.'),
    session.items.map((item, i) => itemTable(app, session, item, i)),
    h('button', { class: 'btn danger wide gap-top-lg', type: 'button', onclick: () => deleteSession(app, session) }, 'Borrar sesión'),
  ];
}

function itemTable(app, session, item, i) {
  const kind = kindOf(app, item);
  let work = 0;
  const rows = item.sets.map((set, k) => {
    const label = PART_NAMES[set.part] ?? String(++work);
    return h('tr', {}, h('td', {}, label), h('td', { class: 'num' },
      h('button', { class: 'set-btn', type: 'button', onclick: () => fixSet(app, session, i, k) }, plateLabel(kind, set).text)));
  });
  return [
    h('h2', {}, item.name),
    item.feel && h('p', { class: 'muted' }, `Cómo estuvo: ${feelName(item.feel)}`),
    h('table', { class: 'set-table' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Serie'), h('th', { scope: 'col' }, 'Lo que hiciste'))),
      h('tbody', {}, rows)),
  ];
}

async function fixSet(app, session, i, k) {
  const item = session.items[i];
  const result = await askNumbers('Corregir serie', item.name, fieldsFor(kindOf(app, item), item.sets[k], app.exerciseById(item.exercise)?.step));
  if (!result) return;
  const items = session.items.map((it, n) => (n !== i ? it : { ...it, sets: it.sets.map((s, m) => (m === k ? { ...s, ...result } : s)) }));
  await app.saveRecords('sessions', [{ ...session, items }]);
  renderRegistro(document.querySelector('#v-registro'), app, session.id);
  toast('Serie corregida.');
}

async function deleteSession(app, session) {
  const answer = await openDialog('¿Borrar esta sesión?', [
    h('p', { class: 'muted' }, 'Se borra del celular y de la computadora en la próxima sincronización.'),
    h('div', { class: 'row-actions' }, submitButton('yes', 'Borrar sesión', 'btn danger'), submitButton('no', 'Cancelar')),
  ]);
  if (answer !== 'yes') return;
  await app.saveRecords('sessions', [{ ...session, deleted: true }]);
  location.hash = '#registro';
  toast('Sesión borrada.');
}
