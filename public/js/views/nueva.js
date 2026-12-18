// Nueva sesión (docs/design/screens.md): do today's workout and log each set with few taps.
import { announce, fill, h, openDialog, submitButton, svg, toast } from '../dom.js';
import { FEELS, changeText, daysBetween, feelName, meansText, num, plateLabel, previewText, reasonText, shortDate, shortValue, syncDetail } from '../format.js';
import { t } from '../i18n.js';
import { askNumbers, fieldsFor } from '../numbers-dialog.js';
import { LOGIN_URL } from './ajustes.js';
import { allSetsDone, anyMarked, cardioParts, changeSetCount, defaultItem, draftItem, earlyFinishGroups, isFinished, lastTimeOf, progress, sessionDone, sessionProgress, startDraft, draftForToday, unfinishedDay } from '../session.js';

const partLabel = (key) => (key === 'w' ? t('warmup') : key === 'c' ? t('cooldown') : t('setN', +key.slice(1) + 1));
const HOLD_MS = 700;
const HOLD_MOVE_PX = 10;
const NO_FLASH = { item: -1, session: false };
const SPARKS = 8;

export function renderNueva(root, app) {
  const routines = app.liveRoutines();
  if (!routines.length) return fill(root, noRoutines(app));
  const today = app.today();
  app.followStoredDraft();
  const routine = app.draft && app.routineById(app.draft.routineId);
  const draft = routine ? draftForToday(app.draft, routine, today) : startDraft(app.routineById(app.nextRoutineId()), today);
  if (draft !== app.draft) app.keepDraft(draft);
  const view = new NuevaView(root, app);
  view.render();
}

// A device that never pulled does not know yet if the account has routines: it says that it
// downloads them, or that the download failed, and shows the empty state only after a pull.
function noRoutines(app) {
  const status = app.syncer.status;
  if (app.pulledOnce || status.state === 'not-configured') {
    return h('div', { class: 'empty' }, h('p', {}, t('noRoutines')), h('a', { class: 'btn', href: '#rutinas' }, t('goRoutines')));
  }
  if (status.state === 'idle' || status.state === 'syncing') return h('div', { class: 'empty', role: 'status' }, h('p', {}, t('nueva.downloading')));
  return h('div', { class: 'empty', role: 'alert' },
    h('p', {}, t('nueva.downloadFailed')),
    h('p', { class: 'muted' }, syncDetail(status)),
    status.state === 'expired'
      ? h('a', { class: 'btn primary', href: LOGIN_URL }, t('aj.loginAgain'))
      : h('button', { class: 'btn primary', type: 'button', onclick: () => app.syncer.now() }, t('shell.retry')));
}

class NuevaView {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.hold = null;
    this.skipClick = false;
    this.flash = null;
    root.onclick = (e) => this.onClick(e);
    root.onchange = (e) => this.onChange(e);
    root.onpointerdown = (e) => this.onPointerDown(e);
    root.onpointermove = (e) => this.onPointerMove(e);
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) root[`on${type}`] = () => this.cancelHold();
    root.oncontextmenu = (e) => this.onContextMenu(e);
  }

  get draft() { return this.app.draft; }
  exercise(id) { return this.app.exerciseById(id); }
  name(id) { return this.exercise(id)?.name ?? id; }
  // Cardio has no sides, also if its exercise once had the setting.
  perSide(item) { return !item.cardio && !!this.exercise(item.exercise)?.perSide; }
  kind(item) { return item.cardio ? 'cardio' : this.exercise(item.exercise)?.kind ?? 'kg'; }

  render() {
    const routine = this.app.routineById(this.draft.routineId);
    // A "just done" animation plays on the next draw only.
    const flash = this.flash ?? NO_FLASH;
    this.flash = null;
    const atTop = this.app.progressBarMode() === 'top';
    fill(this.root,
      this.unfinishedNote(),
      this.header(routine),
      atTop && this.progressBar(flash),
      ...this.draft.items.map((item, i) => this.itemBlock(item, i, flash)),
      h('button', { class: 'btn wide gap-top', type: 'button', data: { act: 'add' } }, t('nueva.addExercise')),
      !atTop && this.progressBar(flash),
      h('button', { class: 'btn primary wide gap-top-lg', type: 'button', data: { act: 'finish' } }, t('nueva.finish')),
    );
  }

  // A session left open on an earlier day: it ends only when the user says how.
  unfinishedNote() {
    const day = unfinishedDay(this.draft, this.app.today());
    if (!day) return null;
    return h('div', { class: 'status', role: 'status' },
      h('p', {}, t('nueva.unfinished', shortDate(day))),
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn primary', type: 'button', data: { act: 'save-old' } }, t('nueva.saveWithDate')),
        h('button', { class: 'btn', type: 'button', data: { act: 'discard' } }, t('nueva.discard'))));
  }

  header(routine) {
    const routines = this.app.liveRoutines();
    const position = routines.findIndex((r) => r.id === routine.id) + 1;
    const chosen = routine.id === this.app.nextRoutineId() ? t('nueva.nextInRotation') : t('nueva.chosen');
    return h('div', { class: 'day-head' },
      h('div', {},
        h('p', { class: 'day-name' }, routine.name),
        h('p', { class: 'muted' }, t('nueva.position', chosen, position, routines.length), h('br'), this.lastText(routine))),
      h('button', { class: 'btn', type: 'button', data: { act: 'change-routine' } }, t('nueva.changeRoutine')));
  }

  // How much of the session is done: one segment for each exercise, all of the same width, that
  // fills green as its sets are marked. "fixed" sticks above the tab bar. A done session turns
  // the block green, with a check. Green, not the accent: yellow marks only the current set.
  progressBar(flash) {
    const mode = this.app.progressBarMode();
    const { done, total } = sessionProgress(this.draft);
    if (mode === 'off' || total === 0) return null;
    const items = this.draft.items;
    const complete = done === total;
    const cls = ['session-progress', complete && 'complete', flash.session && 'celebrate'].filter(Boolean).join(' ');
    return h('div', { class: mode === 'fixed' ? 'progress-dock fixed' : 'progress-dock' },
      h('div', { class: cls },
        complete
          ? this.doneRow(total, items.length)
          : h('p', { class: 'progress-count' },
            h('span', {}, h('b', {}, String(done)), t('nueva.progress', total)),
            h('span', {}, t('nueva.exercisesDone', items.filter(allSetsDone).length, items.length))),
        h('div', { class: 'bar-segs', role: 'progressbar', aria: { label: `${done}${t('nueva.progress', total)}`, valuemin: 0, valuemax: total, valuenow: done } },
          items.map((item, i) => this.segment(item, i === flash.item)))));
  }

  // A segment whose exercise just got its last set flashes, and sparks fly out of it.
  segment(item, justDone) {
    const { done, total } = progress(item);
    return h('span', { class: justDone ? 'bar-seg just-done' : 'bar-seg' },
      h('span', { class: 'bar-trk' }, h('i', { style: { width: `${(100 * done) / total}%` } })),
      justDone && Array.from({ length: SPARKS }, () => h('span', { class: 'spark', aria: { hidden: true } })));
  }

  doneRow(total, exercises) {
    return h('div', { class: 'done-row' },
      svg('svg', { class: 'done-badge', viewBox: '0 0 64 64', aria: { hidden: true } },
        svg('circle', { class: 'disc', cx: 32, cy: 32, r: 29 }),
        svg('path', { class: 'tick', d: 'M18 33l9 9l19-19' })),
      h('div', { class: 'done-text' },
        h('p', { class: 'done-title' }, t('nueva.sessionDone')),
        h('p', {}, `${t('sets', total)} · ${t('exercises', exercises)}`)));
  }

  lastText(routine) {
    const today = this.app.today();
    const sessions = this.app.liveSessions();
    const last = sessions.filter((s) => s.routineId === routine.id).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (last) return t('nueva.lastTime', shortDate(last.date), t('days', daysBetween(last.date, today)));
    const any = [...sessions].sort((a, b) => b.date.localeCompare(a.date))[0];
    return any ? t('nueva.firstWithRoutine', shortDate(any.date), any.routineName) : t('nueva.firstSession');
  }

  itemBlock(item, i, flash) {
    const open = this.draft.open === i;
    const { done, total } = progress(item);
    const finished = done === total;
    const feel = feelName(item.feel);
    const summary = finished ? `✓ ${total}/${total}${feel ? ` · ${feel}` : ''}` : done ? t('nueva.doneOf', done, total) : this.summaryOf(item);
    const cls = ['ex', finished && 'done', i === flash.item && 'just-done'].filter(Boolean).join(' ');
    return h('div', { class: cls },
      h('button', { class: 'ex-head', type: 'button', aria: { expanded: open }, data: { act: 'toggle', i } },
        h('span', { class: 'ex-title' }, this.name(item.exercise), this.perSide(item) && h('span', { class: 'side-tag' }, t('nueva.perSide'))),
        h('span', { class: finished ? 'ex-sum done' : 'ex-sum' }, summary)),
      open && this.itemBody(item, i));
  }

  // The sheet loads on the first tap, so the first screen stays small.
  showInfo(exerciseId) {
    import('../exercise-info.js').then((m) => m.showExerciseInfo(this.app, exerciseId), () => toast(t('shell.loadFailed')));
  }

  summaryOf(item) {
    if (item.cardio) { const s = item.cardio.sets[0]; return t('nueva.cardioSummary', item.cardio.sets.length, num(s.min), num(s.kmh)); }
    return `${t('sets', item.sets.length)} · ${plateLabel(this.kind(item), item.sets[0]).text}`;
  }

  itemBody(item, i) {
    const exercise = this.exercise(item.exercise);
    const kind = this.kind(item);
    const notes = [
      exercise?.means && t('nueva.weightMeans', meansText(exercise.means)),
      item.trial && t('nueva.trial'),
      item.note,
      item.cardio && t('cardioPlates'),
    ].filter(Boolean);
    const why = reasonText(kind, this.app.routineItem(this.draft.routineId, item.exercise)?.reason);
    const sets = item.cardio ? item.cardio.sets : item.sets;
    return h('div', { class: 'ex-body' },
      notes.map((note) => h('p', { class: 'note' }, note)),
      why && h('p', { class: 'why' }, why),
      this.plates(item, i, kind),
      item.cardio && this.restLine(item, i),
      this.lastLine(item, kind),
      h('p', { class: 'muted hint', id: `hold-${i}` }, t('nueva.hint')),
      item.cardio && this.cardioChecks(item, i),
      this.setCounter(sets.length, i),
      this.feelGroup(item, i),
      item.feel && h('p', { class: 'muted next' }, previewText(exercise ?? { kind }, sets, item.feel)),
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn small', type: 'button', onclick: () => this.showInfo(item.exercise) }, t('info.howTo')),
        h('button', { class: 'btn small', type: 'button', data: { act: 'remove', i } }, t('nueva.remove'))));
  }

  plates(item, i, kind) {
    const parts = item.cardio
      ? cardioParts(item.cardio).map((p) => ({
        key: p.key, value: p.value, quiet: p.part !== 'work',
        label: partLabel(p.key),
        short: p.part === 'warmup' ? t('warmupShort') : p.part === 'cooldown' ? t('cooldownShort') : null,
      }))
      : item.sets.map((value, k) => ({ key: String(k), value, quiet: false, label: t('setN', k + 1), short: null }));
    const isDone = (key) => (item.cardio ? !!item.done[key] : item.done[+key]);
    const current = parts.findIndex((p) => !isDone(p.key));
    return h('div', { class: 'plates', style: { '--n': String(Math.min(parts.length, 4)) } },
      parts.map((p, k) => this.plate(i, p, kind, { done: isDone(p.key), current: k === current, perSide: this.perSide(item) })));
  }

  plate(i, part, kind, { done, current, perSide }) {
    const label = plateLabel(kind, part.value);
    const side = perSide && t('nueva.perSide');
    const cls = ['plate', done && 'done', current && 'current', part.quiet && 'quiet'].filter(Boolean).join(' ');
    const state = done
      ? h('span', { class: 'state' }, t('nueva.done'))
      : h('span', { class: 'unit' }, current && !part.quiet ? t('nueva.tapWhenDone') : part.short ?? part.label);
    return h('button', {
      class: cls, type: 'button', data: { plate: `${i}:${part.key}` },
      aria: { pressed: done, label: `${part.label}: ${label.text}${side ? `, ${side}` : ''}`, describedby: `hold-${i}` },
    }, h('span', { class: label.long ? 'big long' : 'big' }, label.big), label.reps && h('span', { class: 'reps' }, label.reps),
    side && h('span', { class: 'side' }, side), state);
  }

  restLine(item, i) {
    const { rest, sets } = item.cardio;
    if (sets.length < 2) return null;
    return h('button', { class: 'rest-btn', type: 'button', data: { act: 'rest', i } },
      t('restBetweenLine'), h('b', {}, t('restValue', num(rest.min), num(rest.kmh))));
  }

  lastLine(item, kind) {
    const last = lastTimeOf(item.exercise, this.app.liveSessions());
    if (!last) return null;
    const sets = last.item.sets.filter((s) => !s.part || s.part === 'work');
    return h('p', { class: 'muted last' }, t('nueva.lastLine', shortDate(last.session.date), sets.map((s) => shortValue(kind, s)).join(' · ')));
  }

  cardioChecks(item, i) {
    const box = (part, label) => h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: item.cardio[part].on, data: { part, i } }), ` ${label}`);
    return h('div', { class: 'checks' }, box('warmup', t('warmup')), box('cooldown', t('cooldown')));
  }

  setCounter(n, i) {
    return h('div', { class: 'count' },
      h('span', {}, t('nueva.setsToday')),
      h('button', { type: 'button', aria: { label: t('removeSet') }, disabled: n <= 1, data: { act: 'count', i, d: -1 } }, '−'),
      h('b', { aria: { live: 'polite' } }, String(n)),
      h('button', { type: 'button', aria: { label: t('addSet') }, data: { act: 'count', i, d: 1 } }, '+'));
  }

  feelGroup(item, i) {
    return [
      h('p', { class: 'feel-q', id: `feel-${i}` }, t('nueva.feelQuestion')),
      h('div', { class: 'seg', role: 'group', aria: { labelledby: `feel-${i}` } },
        FEELS.map((key) => h('button', { type: 'button', aria: { pressed: item.feel === key }, data: { act: 'feel', i, feel: key } }, feelName(key)))),
    ];
  }

  // ---------- events ----------
  onClick(e) {
    const plate = e.target.closest('[data-plate]');
    if (plate) {
      if (this.skipClick) { this.skipClick = false; return; }
      return this.togglePlate(plate.dataset.plate);
    }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const i = +b.dataset.i;
    const item = this.draft.items[i];
    switch (b.dataset.act) {
      case 'toggle': this.draft.open = this.draft.open === i ? -1 : i; return this.commit();
      case 'feel': item.feel = item.feel === b.dataset.feel ? null : b.dataset.feel; return this.afterMark(i);
      case 'count': changeSetCount(item, +b.dataset.d); return this.commit();
      case 'rest': return this.editRest(item);
      case 'remove': return this.removeItem(i);
      case 'add': return this.addExercise();
      case 'change-routine': return this.changeRoutine();
      case 'finish': return this.finish();
      // The user already chose to save the old session as it is: no early finish question.
      case 'save-old': return this.finish({ confirm: false });
      case 'discard': return this.discard();
    }
  }

  onChange(e) {
    const box = e.target;
    if (!box.dataset.part) return;
    this.draft.items[+box.dataset.i].cardio[box.dataset.part].on = box.checked;
    this.commit();
  }

  commit() {
    this.app.saveDraft(this.draft);
    this.render();
  }

  togglePlate(ref) {
    const [i, key] = ref.split(':');
    const item = this.draft.items[+i];
    const before = this.doneNow(+i);
    if (item.cardio) item.done[key] = !item.done[key];
    else item.done[+key] = !item.done[+key];
    this.afterMark(+i, before);
  }

  // What is done now, to compare after a mark: the animations play only when it changes.
  doneNow(i) { return { item: allSetsDone(this.draft.items[i]), session: sessionDone(this.draft) }; }

  // When an exercise has every set done and an answer, open the next one that is not finished.
  afterMark(i, before = this.doneNow(i)) {
    const after = this.doneNow(i);
    this.flash = { item: !before.item && after.item ? i : -1, session: !before.session && after.session };
    if (this.flash.session) announce(t('nueva.sessionDone'));
    if (isFinished(this.draft.items[i])) this.draft.open = this.draft.items.findIndex((it) => !isFinished(it));
    this.commit();
  }

  // ---------- hold a plate 0.7 seconds to edit it; right click or the menu key on a computer ----------
  onPointerDown(e) {
    const plate = e.target.closest('[data-plate]');
    this.skipClick = false;
    if (!plate || e.button !== 0) return;
    this.cancelHold();
    plate.classList.add('holding');
    this.hold = {
      plate, x: e.clientX, y: e.clientY,
      timer: setTimeout(() => {
        plate.classList.remove('holding');
        this.hold = null;
        this.skipClick = true;
        navigator.vibrate?.(20);
        this.editPlate(plate.dataset.plate);
      }, HOLD_MS),
    };
  }

  onPointerMove(e) {
    if (this.hold && Math.hypot(e.clientX - this.hold.x, e.clientY - this.hold.y) > HOLD_MOVE_PX) this.cancelHold();
  }

  cancelHold() {
    if (!this.hold) return;
    clearTimeout(this.hold.timer);
    this.hold.plate.classList.remove('holding');
    this.hold = null;
  }

  onContextMenu(e) {
    const plate = e.target.closest('[data-plate]');
    if (!plate) return;
    e.preventDefault();
    if (e.pointerType === 'touch') return;
    this.cancelHold();
    this.editPlate(plate.dataset.plate);
  }

  // ---------- dialogs ----------
  async editPlate(ref) {
    const [i, key] = ref.split(':');
    const item = this.draft.items[+i];
    const kind = this.kind(item);
    const value = item.cardio ? cardioParts(item.cardio).find((p) => p.key === key).value : item.sets[+key];
    const title = t('nueva.whatYouDid', item.cardio ? partLabel(key) : t('setN', +key + 1));
    const result = await askNumbers(title, this.name(item.exercise), fieldsFor(kind, value, this.exercise(item.exercise)?.step));
    if (!result) return;
    // New numbers only: marking the set done stays its own tap.
    Object.assign(value, result);
    this.draft.edited = true;
    this.commit();
  }

  async editRest(item) {
    const result = await askNumbers(t('restBetween'), this.name(item.exercise), fieldsFor('cardio', item.cardio.rest));
    if (!result) return;
    Object.assign(item.cardio.rest, result);
    this.draft.edited = true;
    this.commit();
  }

  discard() {
    const old = this.draft;
    this.app.saveDraft(startDraft(this.app.routineById(this.app.nextRoutineId()), this.app.today()));
    this.render();
    toast(t('nueva.discarded'), { label: t('undo'), run: () => { this.app.saveDraft(old); this.render(); } });
  }

  removeItem(i) {
    const [removed] = this.draft.items.splice(i, 1);
    this.draft.open = -1;
    this.commit();
    toast(t('nueva.removed', this.name(removed.exercise)), {
      label: t('undo'),
      run: () => { this.draft.items.splice(i, 0, removed); this.draft.open = i; this.commit(); },
    });
  }

  // The picker loads on the first tap, like the sheet, so the first screen stays small.
  async addExercise() {
    const picker = await import('../exercise-picker.js').catch(() => null);
    if (!picker) { toast(t('shell.loadFailed')); return; }
    const id = await picker.pickExercise(this.app, { exclude: new Set(this.draft.items.map((it) => it.exercise)) });
    const exercise = id && this.app.exerciseById(id);
    if (!exercise) return;
    this.draft.items.push(draftItem(defaultItem(exercise, this.app.liveSessions())));
    this.draft.open = this.draft.items.length - 1;
    this.commit();
    announce(t('nueva.added', exercise.name));
  }

  async changeRoutine() {
    const next = this.app.nextRoutineId();
    const id = await openDialog(t('nueva.chooseRoutine'), [
      h('ul', { class: 'day-list' }, this.app.liveRoutines().map((r) =>
        h('li', {}, h('button', { class: 'item', type: 'submit', value: r.id },
          h('span', { class: 'grow' }, h('span', { class: 't' }, r.name), h('span', { class: 's' }, t('exercises', r.items.length))),
          r.id === next && h('span', { class: 'tag' }, t('next')))))),
      submitButton('cancel', t('cancel'), 'btn wide'),
    ]);
    const routine = this.app.routineById(id);
    if (!routine || routine.id === this.draft.routineId) return;
    if (anyMarked(this.draft)) {
      const sure = await openDialog(t('nueva.changeRoutineQ'), [
        h('p', { class: 'muted' }, t('nueva.changeRoutineLoses')),
        h('div', { class: 'row-actions' }, submitButton('yes', t('nueva.changeRoutineYes'), 'btn danger'), submitButton('no', t('cancel'))),
      ]);
      if (sure !== 'yes') return;
    }
    this.app.saveDraft(startDraft(routine, this.app.today()));
    this.render();
  }

  async finish({ confirm = true } = {}) {
    if (!this.draft.items.some((it) => progress(it).done > 0)) return toast(t('nueva.markOne'));
    if (confirm && !(await this.confirmFinish())) return;
    const changes = this.app.shapeChangesOfDraft();
    let chosen = [];
    if (changes.length) {
      const routine = this.app.routineById(this.draft.routineId);
      const boxes = changes.map((c, k) => h('input', { type: 'checkbox', checked: true, value: String(k) }));
      const answer = await openDialog(t('nueva.updateRoutineQ', routine.name), [
        h('p', { class: 'muted' }, t('nueva.updateRoutineText')),
        h('ul', { class: 'plain checks-list' }, changes.map((c, k) => h('li', {}, h('label', { class: 'check' }, boxes[k], ` ${changeText(c, (id) => this.name(id))}`)))),
        h('div', { class: 'row-actions' }, submitButton('update', t('nueva.updateRoutine'), 'btn primary'), submitButton('keep', t('nueva.keepRoutine'))),
      ]);
      if (answer !== 'update' && answer !== 'keep') return;
      if (answer === 'update') chosen = changes.filter((_, k) => boxes[k].checked);
    }
    const { routineName } = await this.app.finishSession(chosen);
    toast(chosen.length ? t('nueva.savedUpdated', routineName) : t('nueva.saved'));
  }

  // Finishing always asks first. A session with sets left also lists what goes to the log and
  // what does not.
  async confirmFinish() {
    const complete = sessionDone(this.draft);
    const { done, inProgress, notStarted } = earlyFinishGroups(this.draft);
    const group = (title, items, value, cls = 'early-list') => items.length > 0 && [
      h('h3', { class: 'early-t' }, title),
      h('ul', { class: cls }, items.map((item) =>
        h('li', {}, h('span', {}, this.name(item.exercise)), h('span', { class: 'v' }, value(progress(item)))))),
    ];
    const answer = await openDialog(complete ? t('nueva.finishQ') : t('nueva.earlyQ'), [
      !complete && h('p', { class: 'muted' }, t('nueva.earlyText')),
      group(t('nueva.earlyDone'), done, (p) => `✓ ${p.total}/${p.total}`, 'early-list ok'),
      group(t('nueva.earlyInProgress'), inProgress, (p) => t('nueva.doneOf', p.done, p.total)),
      group(t('nueva.earlyNotStarted'), notStarted, (p) => t('sets', p.total)),
      h('div', { class: 'row-actions' }, submitButton('finish', complete ? t('nueva.finishYes') : t('nueva.finishAnyway'), 'btn primary'), submitButton('keep', t('nueva.keepTraining'))),
    ]);
    return answer === 'finish';
  }
}
