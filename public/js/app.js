// The app: loads the device copy, keeps it in memory, and shows one screen at a time.
import { $, fill, h } from './dom.js';
import { DB_NAME, deleteMeta, getMeta, loadAll, openStore, saveLocal, setMeta, stamp } from './db.js';
import { deleteDB } from './vendor/idb.js';
import { localDay, syncText } from './format.js';
import { progressRoutine } from './shared/progression.js';
import { nextRoutineId } from './shared/rotation.js';
import { applyChanges, shapeChanges } from './shared/routine-changes.js';
import { routineShape, sessionRecord } from './session.js';
import { Syncer } from './sync.js';
import { DEFAULT_LOW_SETS, DEFAULT_PROGRESS_BAR, renderAjustes, showSyncInAjustes } from './views/ajustes.js';
import { renderNueva } from './views/nueva.js';

const VIEWS = { nueva: 'Nueva sesión', registro: 'Registro', evolucion: 'Evolución', rutinas: 'Rutinas', musculos: 'Músculos', ajustes: 'Ajustes' };
// The first screen needs only Nueva sesión (and Ajustes, whose sync part the app updates).
// The other screens load the first time they open, to keep the first screen small (AGENTS.md).
const screens = { nueva: renderNueva, ajustes: renderAjustes };
const LATER_SCREENS = {
  registro: () => import('./views/registro.js').then((m) => m.renderRegistro),
  evolucion: () => import('./views/evolucion.js').then((m) => m.renderEvolucion),
  rutinas: () => import('./views/rutinas.js').then((m) => m.renderRutinas),
  musculos: () => import('./views/musculos.js').then((m) => m.renderMusculos),
};
const live = (records) => records.filter((r) => !r.deleted);

class App {
  constructor(db, data, { draft, owner }) {
    this.db = db;
    this.data = data;
    this.draft = draft ?? null;
    this.owner = owner ?? null;
    this.syncer = new Syncer(db, { onStatus: (status) => this.onSyncStatus(status), onPulled: () => this.reload() });
  }

  liveRoutines() { return live(this.data.routines).sort((a, b) => a.order - b.order); }
  liveSessions() { return live(this.data.sessions); }
  liveExercises() { return live(this.data.exercises); }
  routineById(id) { return this.liveRoutines().find((r) => r.id === id) ?? null; }
  // Deleted exercises too: past sessions and drafts still need their names.
  exerciseById(id) { return this.data.exercises.find((ex) => ex.id === id) ?? null; }
  exercisesById() { return Object.fromEntries(this.data.exercises.map((ex) => [ex.id, ex])); }
  routineItem(routineId, exerciseId) { return this.routineById(routineId)?.items.find((it) => it.exercise === exerciseId) ?? null; }
  nextRoutineId() { return nextRoutineId(this.data.routines, this.data.sessions); }
  lowSets() { return this.data.settings.find((s) => s.id === 'muscles' && !s.deleted)?.lowSets ?? DEFAULT_LOW_SETS; }
  progressBarMode() { return this.data.settings.find((s) => s.id === 'progress-bar' && !s.deleted)?.mode ?? DEFAULT_PROGRESS_BAR; }
  today() { return localDay(); }

  saveDraft(draft) {
    this.draft = draft;
    setMeta(this.db, 'draft', draft).catch(storageFailed);
  }

  shapeChangesOfDraft() {
    return shapeChanges(this.routineById(this.draft.routineId), routineShape(this.draft));
  }

  // Save today's session, apply the chosen shape changes and the progression to the routine.
  async finishSession(chosenChanges) {
    const routine = this.routineById(this.draft.routineId);
    const session = sessionRecord(this.draft, {
      id: `s-${crypto.randomUUID()}`, date: this.today(), routineName: routine.name,
      nameOf: (id) => this.exerciseById(id)?.name ?? id,
    });
    const next = progressRoutine(applyChanges(routine, chosenChanges), session, this.exercisesById());
    await this.saveRecords('sessions', [session]);
    await this.saveRecords('routines', [next]);
    this.draft = null;
    await deleteMeta(this.db, 'draft');
    show(currentView());
    return { routineName: routine.name };
  }

  // The memory copy changes first, so a screen drawn during the write already shows the edit.
  async saveRecords(table, records) {
    const saved = stamp(records);
    const ids = new Set(saved.map((r) => r.id));
    this.data[table] = [...this.data[table].filter((r) => !ids.has(r.id)), ...saved];
    await saveLocal(this.db, table, saved);
    this.syncer.soon();
    return saved;
  }

  // After a pull wrote records: read the device copy again and redraw, unless a dialog is open
  // (its screen redraws when it closes).
  async reload() {
    this.data = await loadAll(this.db);
    if (!$('#dlg').open) show(currentView());
  }

  async onSyncStatus(status) {
    const bar = $('#sync');
    bar.textContent = syncText(status);
    bar.classList.toggle('warn', ['expired', 'other-account', 'error'].includes(status.state));
    if (status.state === 'ok' || status.state === 'other-account') this.owner = await getMeta(this.db, 'owner');
    if (currentView() === 'ajustes') showSyncInAjustes(this);
  }

  // Logging out: the next person on this device must not see or upload this data.
  async forgetDevice() {
    this.db.close();
    await deleteDB(DB_NAME);
  }
}

let app = null;

// The hash is the route: #view or #view/param (for example #registro/s-1234).
const route = () => {
  const [view, ...rest] = location.hash.slice(1).split('/');
  return view in VIEWS ? { view, param: decodeURIComponent(rest.join('/')) || null } : { view: 'nueva', param: null };
};
const currentView = () => route().view;

let shownView = null;

function show(view) {
  // A new screen starts at its top. The same screen drawn again (after a sync) keeps its place.
  if (view !== shownView) window.scrollTo(0, 0);
  shownView = view;
  $('#title').textContent = VIEWS[view];
  for (const name of Object.keys(VIEWS)) $(`#v-${name}`).hidden = name !== view;
  document.querySelectorAll('.tabs a, .top a').forEach((a) => {
    if (a.dataset.view === view) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  if (app) drawScreen(view, $(`#v-${view}`), view === route().view ? route().param : null);
}

// A screen that failed to load is not remembered, so the retry button loads it again.
function drawScreen(view, root, param) {
  if (screens[view]) return screens[view](root, app, param);
  LATER_SCREENS[view]().then(
    (render) => { screens[view] = render; if (currentView() === view) drawScreen(view, root, param); },
    () => fill(root, h('div', { class: 'empty', role: 'alert' }, h('p', {}, 'Esta pantalla no se pudo cargar. Revisá la conexión y probá de nuevo.'),
      h('button', { class: 'btn', type: 'button', onclick: () => show(view) }, 'Probar de nuevo'))));
}

function storageFailed() {
  fill($('#v-nueva'), h('div', { class: 'empty', role: 'alert' },
    h('p', {}, 'No se pudo guardar en este navegador. Revisá que no esté en modo incógnito y que tenga espacio libre.')));
}

async function boot() {
  window.addEventListener('hashchange', () => show(currentView()));
  show(currentView());
  try {
    const db = await openStore();
    app = new App(db, await loadAll(db), { draft: await getMeta(db, 'draft'), owner: await getMeta(db, 'owner') });
  } catch {
    $('#v-nueva').hidden = false;
    return storageFailed();
  }
  show(currentView());
  if (new URLSearchParams(location.search).has('entrar')) history.replaceState(null, '', '/');
  registerServiceWorker();
  app.syncer.start();
}

// The Content Security Policy requires Trusted Types, and register() takes a script URL,
// so the one policy of the app allows only the service worker's own URL.
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const policy = window.trustedTypes?.createPolicy('sw', {
    createScriptURL: (url) => { if (url !== '/sw.js') throw new TypeError(url); return url; },
  });
  navigator.serviceWorker.register(policy ? policy.createScriptURL('/sw.js') : '/sw.js').catch(() => {});
}

boot();
