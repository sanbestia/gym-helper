// The app: loads the device copy, keeps it in memory, and shows one screen at a time.
import { $, fill, h } from './dom.js';
import { DB_NAME, DRAFT_ID, LOCAL_ONLY_TIME, getMeta, keepLocal, loadAll, openStore, saveLocal, stampChanges } from './db.js';
import { deleteDB } from './vendor/idb.js';
import { resolveExercises } from './catalog.js';
import { localDay, syncText } from './format.js';
import { DEFAULT_LANGUAGE, language, setLanguage, t } from './i18n.js';
import { progressRoutine } from './shared/progression.js';
import { nextRoutineId } from './shared/rotation.js';
import { applyChanges, shapeChanges } from './shared/routine-changes.js';
import { progressionInput, routineShape, sessionRecord, startDraft } from './session.js';
import { watchErrors } from './error-report.js';
import { Syncer } from './sync.js';
import { DEFAULT_LOW_SETS, DEFAULT_PROGRESS_BAR, renderAjustes, showSyncInAjustes } from './views/ajustes.js';
import { renderNueva } from './views/nueva.js';

const VIEWS = ['nueva', 'registro', 'evolucion', 'rutinas', 'musculos', 'ajustes'];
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
// The session in progress is one record of the drafts table (docs/design/data.md). The app works
// on a copy, so a change to it is a change against the stored record.
const draftRecord = (draft) => ({ ...structuredClone(draft), id: DRAFT_ID, deleted: false });
const draftOf = (record) => {
  if (!record || record.deleted) return null;
  const { id, deleted, updatedAt, ...draft } = record;
  return structuredClone(draft);
};

class App {
  constructor(db, data, { owner, pulledOnce }) {
    this.db = db;
    this.data = data;
    this.followStoredDraft();
    this.owner = owner ?? null;
    this.pulledOnce = pulledOnce;   // false on a new device until its first pull ends
    this.syncer = new Syncer(db, {
      onStatus: (status) => this.onSyncStatus(status), onPulled: () => this.reload(),
      // Nueva sesión on screen: a session can change on another device at any moment.
      soonerWhile: () => currentView() === 'nueva',
    });
  }

  liveRoutines() { return live(this.data.routines).sort((a, b) => a.order - b.order); }
  liveSessions() { return live(this.data.sessions); }
  // The built-in exercises with the user's own (catalog.js). The list is made again only when
  // the stored exercises or the language change.
  exercises() {
    if (this.resolved?.from !== this.data.exercises || this.resolved.lang !== language()) {
      this.resolved = { from: this.data.exercises, lang: language(), list: resolveExercises(this.data.exercises) };
    }
    return this.resolved.list;
  }
  liveExercises() { return live(this.exercises()); }
  routineById(id) { return this.liveRoutines().find((r) => r.id === id) ?? null; }
  // Deleted exercises too: past sessions and drafts still need their names.
  exerciseById(id) { return this.exercises().find((ex) => ex.id === id) ?? null; }
  exercisesById() { return Object.fromEntries(this.exercises().map((ex) => [ex.id, ex])); }
  // The record that the device stores for an exercise, if any (a built-in has one only after an edit).
  storedExercise(id) { return this.data.exercises.find((ex) => ex.id === id) ?? null; }
  // A session item keeps the name of its day; a built-in shows its catalog name, which follows the language.
  itemName(item) { const exercise = this.exerciseById(item.exercise); return exercise?.builtIn ? exercise.name : item.name; }
  routineItem(routineId, exerciseId) { return this.routineById(routineId)?.items.find((it) => it.exercise === exerciseId) ?? null; }
  nextRoutineId() { return nextRoutineId(this.data.routines, this.data.sessions); }
  lowSets() { return this.data.settings.find((s) => s.id === 'muscles' && !s.deleted)?.lowSets ?? DEFAULT_LOW_SETS; }
  progressBarMode() { return this.data.settings.find((s) => s.id === 'progress-bar' && !s.deleted)?.mode ?? DEFAULT_PROGRESS_BAR; }
  languageChoice() { return this.data.settings.find((s) => s.id === 'language' && !s.deleted)?.lang ?? DEFAULT_LANGUAGE; }
  today() { return localDay(); }

  storedDraft() { return this.data.drafts.find((r) => r.id === DRAFT_ID) ?? null; }

  // Take the stored draft when it is not the one in memory: a pull brought one from another device.
  followStoredDraft() {
    const stored = this.storedDraft();
    if (this.draftStamp !== undefined && (stored?.updatedAt ?? null) === this.draftStamp) return;
    this.draft = draftOf(stored);
    this.draftStamp = stored?.updatedAt ?? null;
  }

  // A change that the user made: it syncs, and the other devices show it.
  saveDraft(draft) {
    this.draft = draft;
    this.saveRecords('drafts', [draftRecord(draft)]).catch(storageFailed);
    this.draftStamp = this.storedDraft().updatedAt;
  }

  // A change that the app made by itself (a new day, a routine that changed): it stays on this
  // device with the time of the stored copy, so it never replaces a session that another device
  // sent. With the time of the change, a device that opens with an old copy would start a new
  // session and win over the marks of the other device (docs/design/sync.md).
  keepDraft(draft) {
    const record = { ...draftRecord(draft), updatedAt: this.storedDraft()?.updatedAt ?? LOCAL_ONLY_TIME };
    this.draft = draft;
    this.draftStamp = record.updatedAt;
    this.data.drafts = [...this.data.drafts.filter((r) => r.id !== DRAFT_ID), record];
    keepLocal(this.db, 'drafts', record).catch(storageFailed);
  }

  shapeChangesOfDraft() {
    return shapeChanges(this.routineById(this.draft.routineId), routineShape(this.draft));
  }

  // Save the session with its start day, apply the chosen shape changes and the progression to the routine.
  async finishSession(chosenChanges) {
    const routine = this.routineById(this.draft.routineId);
    const session = sessionRecord(this.draft, {
      id: `s-${crypto.randomUUID()}`, date: this.draft.day ?? this.today(), routineName: routine.name,
      nameOf: (id) => this.exerciseById(id)?.name ?? id,
    });
    const next = progressRoutine(applyChanges(routine, chosenChanges), progressionInput(this.draft), this.exercisesById());
    await this.saveRecords('sessions', [session]);
    await this.saveRecords('routines', [next]);
    // The next session replaces this one as a change of the user, so it ends on the other devices too.
    this.saveDraft(startDraft(this.routineById(this.nextRoutineId()), this.today()));
    show(currentView());
    return { routineName: routine.name };
  }

  // The memory copy changes first, so a screen drawn during the write already shows the edit.
  // A record that the edit left as it was is not saved again (stampChanges in db.js).
  async saveRecords(table, records) {
    const saved = stampChanges(records, this.data[table]);
    if (!saved.length) return saved;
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
    await this.applyLanguage();
    if ($('#dlg').open) return;
    this.followStoredDraft();
    show(currentView());
  }

  // The choice is a setting, so it syncs: the other devices switch at their next pull.
  async chooseLanguage(lang) {
    await this.saveRecords('settings', [{ id: 'language', deleted: false, lang }]);
    await this.applyLanguage();
    show(currentView());
  }

  async applyLanguage() {
    if (this.languageChoice() === language()) return;
    await setLanguage(this.languageChoice());
    translateShell();
    this.onSyncStatus(this.syncer.status);
  }

  async onSyncStatus(status) {
    const bar = $('#sync');
    bar.textContent = syncText(status);
    bar.classList.toggle('warn', ['expired', 'other-account', 'error'].includes(status.state));
    if (status.state === 'ok') this.pulledOnce = true;
    if (status.state === 'ok' || status.state === 'other-account') this.owner = await getMeta(this.db, 'owner');
    if (currentView() === 'ajustes') showSyncInAjustes(this);
    // With no routines, Nueva sesión shows the state of the first download.
    if (currentView() === 'nueva' && this.liveRoutines().length === 0 && !$('#dlg').open) show('nueva');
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
  return VIEWS.includes(view) ? { view, param: decodeURIComponent(rest.join('/')) || null } : { view: 'nueva', param: null };
};
const currentView = () => route().view;

let shownView = null;

function show(view) {
  // A new screen starts at its top. The same screen drawn again (after a sync) keeps its place.
  if (view !== shownView) window.scrollTo(0, 0);
  shownView = view;
  $('#title').textContent = t(`view.${view}`);
  for (const name of VIEWS) $(`#v-${name}`).hidden = name !== view;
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
    () => fill(root, h('div', { class: 'empty', role: 'alert' }, h('p', {}, t('shell.loadFailed')),
      h('button', { class: 'btn', type: 'button', onclick: () => show(view) }, t('shell.retry')))));
}

// index.html has the texts of the default language. `data-t` names the text of an element,
// `data-t-label` the text of its aria-label.
function translateShell() {
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
  document.querySelectorAll('[data-t-label]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.tLabel)));
}

function storageFailed() {
  fill($('#v-nueva'), h('div', { class: 'empty', role: 'alert' },
    h('p', {}, t('shell.storageFailed'))));
}

// start-check.js looks for this mark: without it, the app did not start.
const markStarted = () => { document.documentElement.dataset.started = ''; };

async function boot() {
  window.addEventListener('hashchange', () => show(currentView()));
  show(currentView());
  try {
    const db = await openStore();
    app = new App(db, await loadAll(db), {
      owner: await getMeta(db, 'owner'), pulledOnce: (await getMeta(db, 'rev')) !== undefined,
    });
  } catch {
    $('#v-nueva').hidden = false;
    markStarted();
    return storageFailed();
  }
  watchErrors(app.db);
  await app.applyLanguage();
  show(currentView());
  markStarted();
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
  navigator.serviceWorker.register(policy ? policy.createScriptURL('/sw.js') : '/sw.js').then(offerUpdates, () => {});
}

// A new version waits in the service worker until the user taps Update (docs/design/sync.md,
// "New versions"): a reload by itself could come in the middle of a set. The browser looks
// for a new sw.js at each page load; the app also asks when it comes back on screen.
function offerUpdates(registration) {
  if (!registration) return;   // a test browser that blocks service workers gives none
  let updating = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating) location.reload(); });
  const offer = () => {
    const waiting = registration.waiting;
    if (!waiting || !navigator.serviceWorker.controller || $('#update-bar')) return;
    $('#main').prepend(h('div', { id: 'update-bar', class: 'update-bar', role: 'status' },
      h('span', { data: { t: 'shell.newVersion' } }, t('shell.newVersion')),
      h('button', { class: 'btn', type: 'button', data: { t: 'shell.update' }, onclick: () => { updating = true; waiting.postMessage('skip-waiting'); } }, t('shell.update'))));
  };
  offer();
  registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', offer));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') registration.update().catch(() => {}); });
}

boot();
