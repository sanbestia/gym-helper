// Nueva sesión (docs/design/screens.md): do today's workout and log each set with few taps.
import { announce, fill, h, openDialog, submitButton, toast } from '../dom.js';
import { FEELS, changeText, daysBetween, num, plateLabel, plural, previewText, reasonText, shortDate, shortValue } from '../format.js';
import { pickExercise } from '../exercise-picker.js';
import { askNumbers, fieldsFor } from '../numbers-dialog.js';
import { anyMarked, cardioParts, changeSetCount, defaultItem, draftItem, isFinished, lastTimeOf, progress, sessionProgress, startDraft } from '../session.js';

const HOLD_MS = 1000;
const HOLD_MOVE_PX = 10;

export function renderNueva(root, app) {
  const routines = app.liveRoutines();
  if (!routines.length) {
    fill(root, h('div', { class: 'empty' },
      h('p', {}, 'Todavía no tenés rutinas. Llegan con la importación de tu planilla, o creálas en Rutinas.'),
      h('a', { class: 'btn', href: '#rutinas' }, 'Ir a Rutinas')));
    return;
  }
  // Until a set is marked, the session follows its routine: an edit in Rutinas or new targets
  // from another device start it again.
  const routine = app.draft && app.routineById(app.draft.routineId);
  if (!routine) app.saveDraft(startDraft(app.routineById(app.nextRoutineId())));
  else if (routine.updatedAt !== app.draft.routineUpdatedAt && !anyMarked(app.draft)) app.saveDraft(startDraft(routine));
  const view = new NuevaView(root, app);
  view.render();
}

class NuevaView {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.hold = null;
    this.skipClick = false;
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
  kind(item) { return item.cardio ? 'cardio' : this.exercise(item.exercise)?.kind ?? 'kg'; }

  render() {
    const routine = this.app.routineById(this.draft.routineId);
    fill(this.root, 
      this.header(routine),
      this.progressBar(),
      ...this.draft.items.map((item, i) => this.itemBlock(item, i)),
      h('button', { class: 'btn wide gap-top', type: 'button', data: { act: 'add' } }, 'Agregar ejercicio a esta sesión'),
      h('button', { class: 'btn primary wide gap-top-lg', type: 'button', data: { act: 'finish' } }, 'Terminar sesión'),
    );
  }

  header(routine) {
    const routines = this.app.liveRoutines();
    const position = routines.findIndex((r) => r.id === routine.id) + 1;
    const chosen = routine.id === this.app.nextRoutineId() ? 'Siguiente en la rotación' : 'Elegida por vos';
    return h('div', { class: 'day-head' },
      h('div', {},
        h('p', { class: 'day-name' }, routine.name),
        h('p', { class: 'muted' }, `${chosen} · ${position} de ${routines.length}`, h('br'), this.lastText(routine))),
      h('button', { class: 'btn', type: 'button', data: { act: 'change-routine' } }, 'Cambiar rutina'));
  }

  // How much of the session is done. Gray, not the accent: yellow marks only the current set.
  progressBar() {
    const mode = this.app.progressBarMode();
    const { done, total } = sessionProgress(this.draft);
    if (mode === 'off' || total === 0) return null;
    return h('div', { class: mode === 'fixed' ? 'session-progress fixed' : 'session-progress' },
      h('label', { for: 'session-progress' }, h('b', {}, String(done)), ` de ${plural(total, 'serie', 'series')}`),
      h('progress', { id: 'session-progress', max: total, value: done }));
  }

  lastText(routine) {
    const today = this.app.today();
    const sessions = this.app.liveSessions();
    const last = sessions.filter((s) => s.routineId === routine.id).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (last) return `Última vez: ${shortDate(last.date)} (hace ${plural(daysBetween(last.date, today), 'día', 'días')})`;
    const any = [...sessions].sort((a, b) => b.date.localeCompare(a.date))[0];
    return any ? `Primera vez con esta rutina. Última sesión: ${shortDate(any.date)} (${any.routineName})` : 'Primera sesión';
  }

  itemBlock(item, i) {
    const open = this.draft.open === i;
    const { done, total } = progress(item);
    const finished = done === total;
    const feel = FEELS.find(([key]) => key === item.feel)?.[1];
    const summary = finished ? `✓ ${total}/${total}${feel ? ` · ${feel}` : ''}` : done ? `${done}/${total} hechas` : this.summaryOf(item);
    return h('div', { class: 'ex' },
      h('button', { class: 'ex-head', type: 'button', aria: { expanded: open }, data: { act: 'toggle', i } },
        h('span', { class: 'ex-title' }, this.name(item.exercise)),
        h('span', { class: finished ? 'ex-sum done' : 'ex-sum' }, summary)),
      open && this.itemBody(item, i));
  }

  summaryOf(item) {
    if (item.cardio) { const s = item.cardio.sets[0]; return `${item.cardio.sets.length} × ${num(s.min)} min a ${num(s.kmh)} km/h`; }
    return `${plural(item.sets.length, 'serie', 'series')} · ${plateLabel(this.kind(item), item.sets[0]).text}`;
  }

  itemBody(item, i) {
    const exercise = this.exercise(item.exercise);
    const kind = this.kind(item);
    const notes = [
      exercise?.means && `Peso: ${exercise.means}`,
      item.trial && 'Peso de prueba: primera vez con este ejercicio',
      item.note,
      item.cardio && 'Cada placa: velocidad en km/h y tiempo.',
    ].filter(Boolean);
    const why = reasonText(kind, this.app.routineItem(this.draft.routineId, item.exercise)?.reason);
    const sets = item.cardio ? item.cardio.sets : item.sets;
    return h('div', { class: 'ex-body' },
      notes.map((t) => h('p', { class: 'note' }, t)),
      why && h('p', { class: 'why' }, why),
      this.plates(item, i, kind),
      item.cardio && this.restLine(item, i),
      this.lastLine(item, kind),
      h('p', { class: 'muted hint', id: `hold-${i}` }, 'Tocá una serie para marcarla o desmarcarla. Para cambiar los números, mantenela apretada 1 segundo (en la computadora, clic derecho).'),
      item.cardio && this.cardioChecks(item, i),
      this.setCounter(sets.length, i),
      this.feelGroup(item, i),
      item.feel && h('p', { class: 'muted next' }, previewText(exercise ?? { kind }, sets, item.feel)),
      h('button', { class: 'btn small', type: 'button', data: { act: 'remove', i } }, 'Quitar de esta sesión'));
  }

  plates(item, i, kind) {
    const parts = item.cardio
      ? cardioParts(item.cardio).map((p) => ({
        key: p.key, value: p.value, quiet: p.part !== 'work',
        label: p.part === 'warmup' ? 'Calentamiento' : p.part === 'cooldown' ? 'Enfriamiento' : `Serie ${+p.key.slice(1) + 1}`,
        short: p.part === 'warmup' ? 'Calentar' : p.part === 'cooldown' ? 'Enfriar' : null,
      }))
      : item.sets.map((value, k) => ({ key: String(k), value, quiet: false, label: `Serie ${k + 1}`, short: null }));
    const isDone = (key) => (item.cardio ? !!item.done[key] : item.done[+key]);
    const current = parts.findIndex((p) => !isDone(p.key));
    return h('div', { class: 'plates', style: { '--n': String(Math.min(parts.length, 4)) } },
      parts.map((p, k) => this.plate(i, p, kind, { done: isDone(p.key), current: k === current })));
  }

  plate(i, part, kind, { done, current }) {
    const label = plateLabel(kind, part.value);
    const cls = ['plate', done && 'done', current && 'current', part.quiet && 'quiet'].filter(Boolean).join(' ');
    const state = done
      ? h('span', { class: 'state' }, '✓ Hecha')
      : h('span', { class: 'unit' }, current && !part.quiet ? 'Tocá al terminar' : part.short ?? part.label);
    return h('button', {
      class: cls, type: 'button', data: { plate: `${i}:${part.key}` },
      aria: { pressed: done, label: `${part.label}: ${label.text}`, describedby: `hold-${i}` },
    }, h('span', { class: label.long ? 'big long' : 'big' }, label.big), label.reps && h('span', { class: 'reps' }, label.reps), state);
  }

  restLine(item, i) {
    const { rest, sets } = item.cardio;
    if (sets.length < 2) return null;
    return h('button', { class: 'rest-btn', type: 'button', data: { act: 'rest', i } },
      'Descanso entre series: ', h('b', {}, `${num(rest.min)} min a ${num(rest.kmh)} km/h`));
  }

  lastLine(item, kind) {
    const last = lastTimeOf(item.exercise, this.app.liveSessions());
    if (!last) return null;
    const sets = last.item.sets.filter((s) => !s.part || s.part === 'work');
    return h('p', { class: 'muted last' }, `La última vez (${shortDate(last.session.date)}): ${sets.map((s) => shortValue(kind, s)).join(' · ')}`);
  }

  cardioChecks(item, i) {
    const box = (part, label) => h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: item.cardio[part].on, data: { part, i } }), ` ${label}`);
    return h('div', { class: 'checks' }, box('warmup', 'Calentamiento'), box('cooldown', 'Enfriamiento'));
  }

  setCounter(n, i) {
    return h('div', { class: 'count' },
      h('span', {}, 'Series de hoy'),
      h('button', { type: 'button', aria: { label: 'Quitar una serie' }, disabled: n <= 1, data: { act: 'count', i, d: -1 } }, '−'),
      h('b', { aria: { live: 'polite' } }, String(n)),
      h('button', { type: 'button', aria: { label: 'Agregar una serie' }, data: { act: 'count', i, d: 1 } }, '+'));
  }

  feelGroup(item, i) {
    return [
      h('p', { class: 'feel-q', id: `feel-${i}` }, '¿Cómo estuvo este ejercicio?'),
      h('div', { class: 'seg', role: 'group', aria: { labelledby: `feel-${i}` } },
        FEELS.map(([key, word]) => h('button', { type: 'button', aria: { pressed: item.feel === key }, data: { act: 'feel', i, feel: key } }, word))),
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
    if (item.cardio) item.done[key] = !item.done[key];
    else item.done[+key] = !item.done[+key];
    this.afterMark(+i);
  }

  // When an exercise has every set done and an answer, open the next one that is not finished.
  afterMark(i) {
    if (isFinished(this.draft.items[i])) this.draft.open = this.draft.items.findIndex((it) => !isFinished(it));
    this.commit();
  }

  // ---------- hold a plate 1 second to edit it; right click or the menu key on a computer ----------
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
    const title = item.cardio
      ? `${key === 'w' ? 'Calentamiento' : key === 'c' ? 'Enfriamiento' : `Serie ${+key.slice(1) + 1}`}: lo que hiciste`
      : `Serie ${+key + 1}: lo que hiciste`;
    const result = await askNumbers(title, this.name(item.exercise), fieldsFor(kind, value, this.exercise(item.exercise)?.step));
    if (!result) return;
    Object.assign(value, result);
    if (item.cardio) item.done[key] = true;
    else item.done[+key] = true;
    this.afterMark(+i);
  }

  async editRest(item) {
    const result = await askNumbers('Descanso entre series', this.name(item.exercise), fieldsFor('cardio', item.cardio.rest));
    if (!result) return;
    Object.assign(item.cardio.rest, result);
    this.commit();
  }

  removeItem(i) {
    const [removed] = this.draft.items.splice(i, 1);
    this.draft.open = -1;
    this.commit();
    toast(`${this.name(removed.exercise)}: quitado de esta sesión.`, {
      label: 'Deshacer',
      run: () => { this.draft.items.splice(i, 0, removed); this.draft.open = i; this.commit(); },
    });
  }

  async addExercise() {
    const id = await pickExercise(this.app, { exclude: new Set(this.draft.items.map((it) => it.exercise)) });
    const exercise = id && this.app.exerciseById(id);
    if (!exercise) return;
    this.draft.items.push(draftItem(defaultItem(exercise, this.app.liveSessions())));
    this.draft.open = this.draft.items.length - 1;
    this.commit();
    announce(`${exercise.name}: agregado a esta sesión.`);
  }

  async changeRoutine() {
    const next = this.app.nextRoutineId();
    const id = await openDialog('Elegir rutina', [
      h('ul', { class: 'day-list' }, this.app.liveRoutines().map((r) =>
        h('li', {}, h('button', { class: 'item', type: 'submit', value: r.id },
          h('span', { class: 'grow' }, h('span', { class: 't' }, r.name), h('span', { class: 's' }, plural(r.items.length, 'ejercicio', 'ejercicios'))),
          r.id === next && h('span', { class: 'tag' }, 'Siguiente'))))),
      submitButton('cancel', 'Cancelar', 'btn wide'),
    ]);
    const routine = this.app.routineById(id);
    if (!routine || routine.id === this.draft.routineId) return;
    if (anyMarked(this.draft)) {
      const sure = await openDialog('¿Cambiar de rutina?', [
        h('p', { class: 'muted' }, 'Se pierde lo que marcaste en esta sesión.'),
        h('div', { class: 'row-actions' }, submitButton('yes', 'Cambiar de rutina', 'btn danger'), submitButton('no', 'Cancelar')),
      ]);
      if (sure !== 'yes') return;
    }
    this.app.saveDraft(startDraft(routine));
    this.render();
  }

  async finish() {
    if (!this.draft.items.some((it) => progress(it).done > 0)) return toast('Marcá al menos una serie antes de terminar.');
    const changes = this.app.shapeChangesOfDraft();
    let chosen = [];
    if (changes.length) {
      const routine = this.app.routineById(this.draft.routineId);
      const boxes = changes.map((c, k) => h('input', { type: 'checkbox', checked: true, value: String(k) }));
      const answer = await openDialog(`¿Actualizar la rutina ${routine.name}?`, [
        h('p', { class: 'muted' }, 'Hoy cambiaste la forma de la rutina. Marcá los cambios que querés guardar para las próximas veces. Los pesos y las velocidades siguen la regla de siempre.'),
        h('ul', { class: 'plain checks-list' }, changes.map((c, k) => h('li', {}, h('label', { class: 'check' }, boxes[k], ` ${changeText(c, (id) => this.name(id))}`)))),
        h('div', { class: 'row-actions' }, submitButton('update', 'Actualizar rutina', 'btn primary'), submitButton('keep', 'Dejar la rutina como está')),
      ]);
      if (answer !== 'update' && answer !== 'keep') return;
      if (answer === 'update') chosen = changes.filter((_, k) => boxes[k].checked);
    }
    const { routineName } = await this.app.finishSession(chosen);
    toast(chosen.length ? `Sesión guardada y rutina ${routineName} actualizada.` : 'Sesión guardada.');
  }
}
