// Clickable mockup of the gym helper. No libraries.
// Data: data.local.js (DATA: catalog, routines, muscles) and history.local.js (HISTORY: the owner's sheet).
// Both are personal and git ignores them; start.js loads this file only when they exist.
'use strict';

const VIEWS = { nueva: 'Nueva sesión', registro: 'Registro', evolucion: 'Evolución', rutinas: 'Rutinas', musculos: 'Músculos', ajustes: 'Ajustes' };
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const TODAY = new Date('2026-12-11T12:00:00');
const DAY_MS = 86400000;
const FEELS = ['Fácil', 'Desafiante', 'Demasiado'];
const HOLD_MS = 1000, HOLD_MOVE_PX = 10;
const BREAK_DAYS = 21;                 // longer gaps are drawn dashed in Evolución
const CARDIO_STEP_KMH = 0.5;
const MEANS = ['', 'total de ambas mancuernas', 'pila / 2 (polea móvil)', 'discos', 'máquina', 'peso corporal'];
const KIND_NAMES = { kg: 'Con peso', bw: 'Peso corporal', time: 'Tiempo', cardio: 'Cardio' };
const PERIODS = [['3m', '3 meses', 92], ['1a', '1 año', 366], ['todo', 'Todo', 1e5]];

// ---------- state ----------
let uidCounter = 0;
const uid = () => `u${++uidCounter}`;
const clone = (x) => structuredClone(x);
const withUids = (r) => ({ ...r, items: r.items.map((it) => ({ ...it, uid: uid() })) });

const CAT = clone(DATA.catalog);
let ROUTINES = clone(DATA.routines).map(withUids);
let HIST = (typeof HISTORY === 'undefined' ? [] : HISTORY).map(expandHistory);

const S = {
  view: 'nueva', mock: 'ok', syncedAt: new Date(),
  nextId: ROUTINES[0].id, cur: null, openEx: 0, lowSets: 6,
  regDetail: null, regLimit: 40,
  evoDetail: null, evoFilter: 'rut', evoQuery: '', period: '3m', evoMetric: 0, evoPoint: null,
  rutDetail: null,
  musMode: 'all', musDay: ROUTINES[0].id, musSel: null,
};

function expandHistory([id, date, routine, items]) {
  return {
    id, date, routine, routineId: null,
    items: items.map(([ex, name, sets]) => ({ ex, name, feel: null, sets: sets.map((v) => valueFromRaw(CAT[ex].kind, v)) })),
  };
}
function valueFromRaw(kind, v) {
  if (kind === 'cardio') return { kmh: v[0], min: v[1], part: 'work' };
  if (kind === 'time') return { seconds: v[0] };
  return { kg: v[0], reps: v[1] };
}

// ---------- small helpers ----------
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
const parseNum = (t) => Number(String(t).replace(',', '.'));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const fold = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const dateOf = (iso) => new Date(iso + 'T12:00:00');
const mon = (d) => MONTHS[d.getMonth()].slice(0, 3);
const shortDate = (iso) => { const d = dateOf(iso); return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${mon(d)}`; };
const longDate = (iso) => { const d = dateOf(iso); return `${d.getDate()} ${mon(d)} ${d.getFullYear()}`; };
const daysAgo = (iso) => Math.round((TODAY - dateOf(iso)) / DAY_MS);
const hhmm = (d) => d.toTimeString().slice(0, 5);
const routineById = (id) => ROUTINES.find((r) => r.id === id);
const exName = (id) => CAT[id].name;
const muscleName = (id) => DATA.muscleNames[id] || id;
const isoDaysAgo = (n) => new Date(TODAY - n * DAY_MS).toISOString().slice(0, 10);

function announce(text) { $('#live').textContent = ''; setTimeout(() => { $('#live').textContent = text; }, 30); }

function toast(text, action) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status');
  t.append(text);
  if (action) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'toast-btn'; b.textContent = action.label;
    b.addEventListener('click', () => { t.remove(); action.run(); });
    t.append(b);
  }
  document.body.append(t);
  setTimeout(() => t.remove(), action ? 6000 : 3200);
}

function markPending() {
  if (S.mock === 'ok') S.mock = 'pending';
  $('#mock-state').value = S.mock;
}

// ---------- values: labels per kind ----------
function plateLabel(kind, v) {
  if (kind === 'cardio') return { big: num(v.kmh), reps: `${num(v.min)} min`, text: `${num(v.kmh)} km/h, ${num(v.min)} min` };
  if (kind === 'time') return { big: `${v.seconds} s`, reps: '', text: `${v.seconds} segundos` };
  if (v.kg == null) return { big: 'PC', reps: `× ${num(v.reps)}`, text: `peso corporal × ${num(v.reps)}` };
  return { big: num(v.kg), reps: `× ${num(v.reps)}`, text: `${num(v.kg)} kg × ${num(v.reps)}` };
}
const shortValue = (kind, v) => {
  if (kind === 'cardio') return `${num(v.kmh)} km/h · ${num(v.min)} min`;
  if (kind === 'time') return `${v.seconds} s`;
  return v.kg == null ? `PC × ${num(v.reps)}` : `${num(v.kg)} × ${num(v.reps)}`;
};
function fieldsFor(kind, v, step) {
  if (kind === 'cardio') return [{ id: 'kmh', label: 'Velocidad (km/h)', value: v.kmh, step: CARDIO_STEP_KMH }, { id: 'min', label: 'Tiempo (min)', value: v.min, step: 0.5 }];
  if (kind === 'time') return [{ id: 'seconds', label: 'Segundos', value: v.seconds, step: 5 }];
  if (kind === 'bw' || v.kg == null) return [{ id: 'reps', label: 'Repeticiones', value: v.reps, step: 1 }];
  return [{ id: 'kg', label: 'Peso (kg)', value: v.kg, step: step || 2.5 }, { id: 'reps', label: 'Repeticiones', value: v.reps, step: 1 }];
}

// ---------- the progression rule (docs/design/data.md) ----------
// Up: the first set lighter than the set before it; if all are equal, set 1.
// Down: the reverse step: the last set heavier than the set after it; if all are equal, the last set.
function setToAdjust(kgs, direction) {
  if (direction > 0) { const i = kgs.findIndex((w, j) => j > 0 && w < kgs[j - 1]); return i === -1 ? 0 : i; }
  for (let j = kgs.length - 2; j >= 0; j--) if (kgs[j] > kgs[j + 1]) return j;
  return kgs.length - 1;
}
// Next targets of one exercise from this session's values and the answer: {sets or cardio, why, preview}.
function nextTargets(ex, values, feel) {
  const kind = CAT[ex].kind;
  const answered = feel ? `la última vez fue ${feel.toLowerCase()}` : 'la última vez no marcaste cómo estuvo';
  if (kind === 'cardio') {
    const dir = feel === 'Fácil' ? 1 : feel === 'Demasiado' ? -1 : 0;
    const sets = values.map((v) => ({ ...v, kmh: Math.max(0, v.kmh + dir * CARDIO_STEP_KMH) }));
    const why = dir ? `${dir > 0 ? 'Sube' : 'Baja'} ${num(CARDIO_STEP_KMH)} km/h: ${answered}` : `Misma velocidad: ${answered}`;
    return { sets, why, preview: dir ? `La próxima vez: ${dir > 0 ? '+' : '−'}${num(CARDIO_STEP_KMH)} km/h en cada serie.` : 'La próxima vez: la misma velocidad.' };
  }
  if (kind !== 'kg' || values.some((v) => v.kg == null)) {
    return { sets: values, why: 'Peso corporal o tiempo: el objetivo no cambia', preview: 'Peso corporal o tiempo: el objetivo no cambia.' };
  }
  if (feel !== 'Fácil' && feel !== 'Demasiado') return { sets: values, why: `Mismo peso: ${answered}`, preview: 'La próxima vez: los mismos pesos.' };
  const step = CAT[ex].step || 2.5, dir = feel === 'Fácil' ? 1 : -1, kgs = values.map((v) => v.kg), k = setToAdjust(kgs, dir);
  const kg = Math.max(0, Math.round((kgs[k] + dir * step) * 100) / 100);
  return { sets: values.map((v, j) => (j === k ? { ...v, kg } : v)),
    why: `${dir > 0 ? 'Sube' : 'Baja'} la serie ${k + 1} (${dir > 0 ? '+' : '−'}${num(step)} kg): ${answered}`,
    preview: `La próxima vez: serie ${k + 1} a ${num(kg)} kg.` };
}

// ---------- history lookups ----------
function lastSessionWith(ex) {
  for (const s of HIST) { const it = s.items.find((x) => x.ex === ex); if (it) return { session: s, item: it }; }
  return null;
}
const routinesUsing = (ex) => ROUTINES.filter((r) => r.items.some((it) => it.ex === ex));

// ---------- frame ----------
function renderSync() {
  const el = $('#sync');
  el.classList.toggle('warn', S.mock === 'error');
  el.textContent = {
    ok: `Sincronizado ${hhmm(S.syncedAt)}`, pending: 'Cambios sin subir', offline: 'Sin conexión · cambios pendientes',
    error: 'Error de sincronización', empty: 'Sin datos', loading: 'Sincronizando…',
  }[S.mock];
}
function show(view) {
  if (!VIEWS[view]) view = 'nueva';
  S.view = view;
  $('#title').textContent = VIEWS[view];
  for (const v of Object.keys(VIEWS)) $(`#v-${v}`).hidden = v !== view;
  document.querySelectorAll('.tabs a').forEach((a) => {
    if (a.dataset.view === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  $('#main').setAttribute('aria-label', VIEWS[view]);
  render();
}
function render() {
  renderSync();
  ({ nueva: renderNueva, registro: renderRegistro, evolucion: renderEvolucion, rutinas: renderRutinas, musculos: renderMusculos, ajustes: renderAjustes })[S.view]();
}
function emptyState(view, text, actionLabel, actionHash) {
  $(`#v-${view}`).innerHTML = `<div class="empty"><p>${esc(text)}</p>${actionLabel ? `<a class="btn primary" style="display:inline-flex;align-items:center" href="${actionHash}">${esc(actionLabel)}</a>` : ''}</div>`;
}
const loadingState = (view, text) => { $(`#v-${view}`).innerHTML = `<div class="empty" role="status"><p>${esc(text)}</p></div>`; };
const handleSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';

// ---------- shared dialogs ----------
let setDialogSave = null;
function openSetDialog({ title, sub = '', fields, save }) {
  $('#dlg-set-t').textContent = title;
  $('#dlg-set-s').textContent = sub;
  $('#set-fields').innerHTML = fields.map((f) => `<label for="in-${f.id}">${esc(f.label)}</label>
    <div class="stepper"><button type="button" data-step="${f.id}:-1" data-size="${f.step}" aria-label="Menos: ${esc(f.label)}">−</button>
    <input id="in-${f.id}" inputmode="decimal" type="text" value="${esc(num(f.value ?? 0))}">
    <button type="button" data-step="${f.id}:1" data-size="${f.step}" aria-label="Más: ${esc(f.label)}">+</button></div>`).join('');
  setDialogSave = () => {
    const out = {};
    for (const f of fields) {
      const v = parseNum($(`#in-${f.id}`).value);
      if (!Number.isFinite(v) || v < 0) { toast(`${f.label}: tiene que ser un número.`); return; }
      out[f.id] = v;
    }
    save(out);
  };
  $('#dlg-set').returnValue = '';
  $('#dlg-set').showModal();
}
$('#set-form').addEventListener('click', (e) => {
  const b = e.target.closest('[data-step]'); if (!b) return;
  const [id, dir] = b.dataset.step.split(':'), input = $(`#in-${id}`);
  input.value = num(Math.max(0, parseNum(input.value || 0) + Number(dir) * Number(b.dataset.size)));
});
$('#dlg-set').addEventListener('close', () => {
  if ($('#dlg-set').returnValue === 'save' && setDialogSave) setDialogSave();
  setDialogSave = null;
});

let confirmYes = null;
function confirmDialog({ title, text, yes, onYes }) {
  $('#dlg-confirm-t').textContent = title;
  $('#dlg-confirm-p').textContent = text;
  $('#dlg-confirm-yes').textContent = yes;
  confirmYes = onYes;
  $('#dlg-confirm').returnValue = '';
  $('#dlg-confirm').showModal();
}
$('#dlg-confirm').addEventListener('close', () => {
  if ($('#dlg-confirm').returnValue === 'yes' && confirmYes) confirmYes();
  confirmYes = null;
});

// Exercise picker: search the catalog, or create / edit an exercise.
let pickerDone = null, editingEx = null;
function openPicker(onPick) {
  pickerDone = onPick; editingEx = null;
  $('#dlg-ex-t').textContent = 'Agregar ejercicio';
  $('#ex-search').hidden = false; $('#ex-form').hidden = true;
  $('#ex-q').value = '';
  renderPickerResults();
  $('#dlg-ex').showModal();
  $('#ex-q').focus();
}
function renderPickerResults() {
  const q = fold($('#ex-q').value.trim());
  const all = Object.values(CAT).filter((c) => !q || fold(c.name).includes(q) || c.sheet.some((n) => fold(n).includes(q)));
  const used = all.filter((c) => routinesUsing(c.id).length).sort((a, b) => a.name.localeCompare(b.name));
  const other = all.filter((c) => !routinesUsing(c.id).length).sort((a, b) => a.name.localeCompare(b.name));
  const row = (c) => `<li><button class="item" type="button" data-pick="${c.id}"><span class="grow"><span class="t">${esc(c.name)}</span>
    <span class="s">${esc(KIND_NAMES[c.kind])}${routinesUsing(c.id).length ? ` · ${esc(routinesUsing(c.id).map((r) => r.name).join(', '))}` : ''}</span></span></button></li>`;
  $('#ex-results').innerHTML = (used.length ? `<li class="group">En tus rutinas</li>${used.map(row).join('')}` : '')
    + (other.length ? `<li class="group">Otros ejercicios</li>${other.map(row).join('')}` : '')
    + (!all.length ? '<li class="muted">Ningún ejercicio tiene ese nombre.</li>' : '');
  $('#ex-create').textContent = q ? `Crear «${$('#ex-q').value.trim()}»` : 'Crear un ejercicio nuevo';
}
function openExerciseForm(ex, presetName) {
  editingEx = ex;
  const c = ex ? CAT[ex] : { name: presetName || '', kind: 'kg', means: '', step: 2.5, muscles: { p: [], s: [] } };
  $('#dlg-ex-t').textContent = ex ? 'Editar ejercicio' : 'Crear ejercicio';
  $('#ex-search').hidden = true; $('#ex-form').hidden = false;
  $('#f-name').value = c.name;
  $('#f-kind').value = c.kind; $('#f-kind').disabled = !!ex;
  $('#f-kind-note').hidden = !ex;
  $('#f-means').innerHTML = MEANS.map((m) => `<option value="${esc(m)}" ${m === c.means ? 'selected' : ''}>${m ? esc(m) : 'nada especial'}</option>`).join('');
  $('#f-step').value = num(c.step || 0);
  const boxes = (role) => Object.keys(DATA.muscleNames).sort((a, b) => muscleName(a).localeCompare(muscleName(b)))
    .map((m) => `<label class="check"><input type="checkbox" name="${role}" value="${m}" ${c.muscles[role].includes(m) ? 'checked' : ''}> ${esc(muscleName(m))}</label>`).join('');
  $('#f-mus-p').innerHTML = boxes('p'); $('#f-mus-s').innerHTML = boxes('s');
  if (!$('#dlg-ex').open) $('#dlg-ex').showModal();
  $('#f-name').focus();
}
function saveExerciseForm() {
  const name = $('#f-name').value.trim();
  if (!name) { toast('Poné un nombre.'); return; }
  const picked = (role) => [...document.querySelectorAll(`#ex-form input[name="${role}"]:checked`)].map((i) => i.value);
  const fields = { name, means: $('#f-means').value, step: parseNum($('#f-step').value) || 0, muscles: { p: picked('p'), s: picked('s').filter((m) => !picked('p').includes(m)) } };
  if (editingEx) { Object.assign(CAT[editingEx], fields); toast('Ejercicio guardado.'); $('#dlg-ex').close(); markPending(); render(); return; }
  let id = fold(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ejercicio';
  while (CAT[id]) id += '-2';
  CAT[id] = { id, kind: $('#f-kind').value, sheet: [], ...fields };
  $('#dlg-ex').close();
  markPending();
  if (pickerDone) pickerDone(id);
}
$('#ex-q').addEventListener('input', renderPickerResults);
$('#dlg-ex').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.pick) { $('#dlg-ex').close(); if (pickerDone) pickerDone(b.dataset.pick); return; }
  if (b.id === 'ex-create') return openExerciseForm(null, $('#ex-q').value.trim());
  if (b.id === 'ex-form-back') { if (editingEx) { $('#dlg-ex').close(); return; } $('#ex-search').hidden = false; $('#ex-form').hidden = true; $('#dlg-ex-t').textContent = 'Agregar ejercicio'; return; }
  if (b.id === 'ex-form-save') return saveExerciseForm();
});

// Default targets for an exercise added to a routine or a session: its last logged sets, else a plain start.
function defaultItem(ex) {
  const c = CAT[ex], last = lastSessionWith(ex);
  if (c.kind === 'cardio') {
    const work = last ? last.item.sets.filter((v) => v.part === 'work').map((v) => ({ kmh: v.kmh, min: v.min })) : [{ kmh: 10, min: 20 }];
    return { ex, uid: uid(), note: '', cardio: { warmup: { on: false, kmh: 9.5, min: 3 }, sets: work, rest: { kmh: 5, min: 2 }, cooldown: { on: false, kmh: 9.5, min: 3 } } };
  }
  const blank = c.kind === 'time' ? { seconds: 30 } : c.kind === 'bw' ? { kg: null, reps: 10 } : { kg: 0, reps: 12 };
  return { ex, uid: uid(), trial: !last, sets: last ? last.item.sets.map((v) => ({ ...v })) : [0, 1, 2].map(() => ({ ...blank })) };
}

// ---------- drag to reorder (handle only), with Arrow Up/Down on the handle ----------
// Press a handle: every row collapses to its name in COLLAPSE_MS, and the page scrolls so the held row stays under the finger.
// Moves count only after DRAG_READY_MS, so nothing moves by mistake while the layout changes.
// Then the held row glides to the finger in CATCH_UP_MS and follows it, and the other rows slide to make room.
// On drop, the rows expand again.
const COLLAPSE_MS = 200, DRAG_READY_MS = 300, CATCH_UP_MS = 100, EDGE_PX = 48, AUTOSCROLL_MAX_PX = 12;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const easeOut = (p) => 1 - (1 - p) ** 3;
const sortRows = (list) => [...list.querySelectorAll(':scope > .sort-row')];
const rowHeights = (rows) => new Map(rows.map((r) => [r.dataset.sortId, r.offsetHeight]));
const naturalCenter = (row, listTop) => listTop + row.offsetTop + row.offsetHeight / 2;   // without its transform
let drag = null;

function animateHeights(rows, from, ms) {
  if (!ms) return;
  for (const r of rows) {
    const h0 = from.get(r.dataset.sortId), h1 = r.offsetHeight;
    if (h0 != null && h0 !== h1) r.animate([{ height: `${h0}px` }, { height: `${h1}px` }], { duration: ms, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }
}
function onHandleDown(e) {
  const handle = e.target.closest('.handle'); if (!handle || e.button !== 0 || drag) return;
  e.preventDefault();
  const row = handle.closest('.sort-row'), list = row.parentElement, rows = sortRows(list);
  handle.setPointerCapture(e.pointerId);
  const before = rowHeights(rows), centerBefore = row.getBoundingClientRect().top + row.offsetHeight / 2;
  $('#main').style.minHeight = `${$('#main').offsetHeight}px`;   // keeps the scroll range while the rows are short
  document.documentElement.classList.add('sorting-page');
  list.classList.add('sorting'); row.classList.add('dragging');
  const ms = reducedMotion() ? 0 : COLLAPSE_MS;
  animateHeights(rows, before, ms);
  drag = { list, row, rows, pointerId: e.pointerId, from: rows.indexOf(row), to: rows.indexOf(row), start: performance.now(),
    collapseMs: ms, anchorY: e.clientY, offset0: centerBefore - e.clientY, pointerY: e.clientY, readyAt: null, readyOffset: 0,
    gap: parseFloat(getComputedStyle(list).rowGap) || 0, frame: 0 };
  drag.frame = requestAnimationFrame(dragFrame);
}
function dragFrame(now) {
  if (!drag) return;
  const d = drag;
  if (now - d.start < DRAG_READY_MS) holdUnderFinger(d, now - d.start);
  else {
    if (d.readyAt == null) { d.readyAt = now; d.readyOffset = d.pointerY - d.anchorY; }
    const p = d.collapseMs ? Math.min(1, (now - d.readyAt) / CATCH_UP_MS) : 1;
    autoScroll(d);
    placeRows(d, d.pointerY - d.readyOffset * (1 - easeOut(p)));
  }
  d.frame = requestAnimationFrame(dragFrame);
}
// While the rows collapse, the held row glides from where it was to the finger, and the page scrolls to keep it there.
function holdUnderFinger(d, elapsed) {
  const p = d.collapseMs ? Math.min(1, elapsed / d.collapseMs) : 1;
  const target = d.anchorY + d.offset0 * (1 - easeOut(p));
  window.scrollBy(0, naturalCenter(d.row, d.list.getBoundingClientRect().top) - target);
  d.row.style.transform = `translateY(${target - naturalCenter(d.row, d.list.getBoundingClientRect().top)}px)`;
}
// The held row goes to `wanted` (the finger), inside the list. The rows it passes slide by its height to open its new place.
function placeRows(d, wanted) {
  const box = d.list.getBoundingClientRect(), h = d.row.offsetHeight, gap = d.gap;
  const center = Math.min(box.bottom - h / 2, Math.max(box.top + h / 2, wanted));
  d.row.style.transform = `translateY(${center - naturalCenter(d.row, box.top)}px)`;
  d.to = d.rows.filter((r) => r !== d.row && naturalCenter(r, box.top) < center).length;
  d.rows.forEach((r, i) => {
    if (r === d.row) return;
    const shift = d.from < i && i <= d.to ? -(h + gap) : d.to <= i && i < d.from ? h + gap : 0;
    r.style.transform = shift ? `translateY(${shift}px)` : '';
  });
}
// Near the top or bottom edge the page scrolls, but only while the list goes on past that edge.
function autoScroll(d) {
  const y = d.pointerY, list = d.list.getBoundingClientRect();
  const top = $('.top').getBoundingClientRect().bottom + EDGE_PX, tabs = $('.tabs').getBoundingClientRect();
  const bottom = (tabs.width > tabs.height ? tabs.top : innerHeight) - EDGE_PX;
  const over = y < top && list.top < top ? y - top : y > bottom && list.bottom > bottom ? y - bottom : 0;
  if (over) window.scrollBy(0, Math.max(-AUTOSCROLL_MAX_PX, Math.min(AUTOSCROLL_MAX_PX, over / 3)));
}
function onHandleMove(e) { if (drag && e.pointerId === drag.pointerId) drag.pointerY = e.clientY; }
function endDrag(e, cancelled) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const d = drag; drag = null; cancelAnimationFrame(d.frame);
  const id = d.row.dataset.sortId, collapsed = rowHeights(d.rows), keepTop = d.row.getBoundingClientRect().top;
  document.documentElement.classList.remove('sorting-page');
  const order = d.rows.map((r) => r.dataset.sortId);
  if (!cancelled && d.readyAt != null && d.to !== d.from) {
    order.splice(d.to, 0, order.splice(d.from, 1)[0]);
    applyOrder(d.list.dataset.sort, order, id);
  } else render();
  expandAround(id, keepTop, collapsed);
}
// After the drop the rows grow back to full size, and the page scrolls so the moved row stays where it was dropped.
function expandAround(id, keepTop, from) {
  const row = document.querySelector(`.sort-row[data-sort-id="${id}"]`);
  const done = () => { $('#main').style.minHeight = ''; if (row) row.parentElement.classList.remove('expanding'); };
  if (!row) return done();
  const ms = reducedMotion() ? 0 : COLLAPSE_MS, start = performance.now();
  row.parentElement.classList.add('expanding');
  animateHeights(sortRows(row.parentElement), from, ms);
  const keep = (now) => {
    window.scrollBy(0, row.getBoundingClientRect().top - keepTop);
    if (now - start < ms) requestAnimationFrame(keep); else done();
  };
  keep(start);
}
function onHandleKey(e) {
  const handle = e.target.closest('.handle'); if (!handle || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const row = handle.closest('.sort-row'), list = row.parentElement;
  const order = [...list.querySelectorAll(':scope > .sort-row')].map((r) => r.dataset.sortId);
  const i = order.indexOf(row.dataset.sortId), j = e.key === 'ArrowUp' ? i - 1 : i + 1;
  if (j < 0 || j >= order.length) return;
  [order[i], order[j]] = [order[j], order[i]];
  applyOrder(list.dataset.sort, order, row.dataset.sortId);
}
function applyOrder(kind, order, movedId) {
  let name, list;
  if (kind === 'routines') {
    ROUTINES = order.map((id) => routineById(id)); list = ROUTINES; name = routineById(movedId).name;
  } else {
    const r = routineById(S.rutDetail);
    r.items = order.map((u) => r.items.find((it) => it.uid === u)); list = r.items; name = exName(r.items.find((it) => it.uid === movedId).ex);
  }
  const pos = list.findIndex((x) => (x.uid || x.id) === movedId) + 1;
  markPending(); render();
  const h = document.querySelector(`.sort-row[data-sort-id="${movedId}"] .handle`); if (h) h.focus({ preventScroll: true });
  announce(`${name}: posición ${pos} de ${list.length}.`);
}
document.addEventListener('pointerdown', onHandleDown);
document.addEventListener('pointermove', onHandleMove);
document.addEventListener('pointerup', (e) => endDrag(e, false));
document.addEventListener('pointercancel', (e) => endDrag(e, true));
document.addEventListener('keydown', onHandleKey);

// ---------- cardio blocks: the plates of one cardio item ----------
// Parts in order: warm-up (if on), work sets, cool-down (if on). Each part has a key: w, s0..sN, c.
function cardioParts(c) {
  const parts = [];
  if (c.warmup.on) parts.push({ key: 'w', label: 'Calentamiento', short: 'Calentar', quiet: true, v: c.warmup });
  c.sets.forEach((v, k) => parts.push({ key: `s${k}`, label: `Serie ${k + 1}`, quiet: false, v }));
  if (c.cooldown.on) parts.push({ key: 'c', label: 'Enfriamiento', short: 'Enfriar', quiet: true, v: c.cooldown });
  return parts;
}
const cardioPart = (c, key) => (key === 'w' ? c.warmup : key === 'c' ? c.cooldown : key === 'rest' ? c.rest : c.sets[+key.slice(1)]);
function restLine(c, attr) {
  if (c.sets.length < 2) return '';
  return `<button class="rest-btn" type="button" ${attr}>Descanso entre series: <b>${num(c.rest.min)} min a ${num(c.rest.kmh)} km/h</b></button>`;
}
function cardioControls(i, c, prefix) {
  return `<div class="checks"><label class="check"><input type="checkbox" data-${prefix}-warm="${i}" ${c.warmup.on ? 'checked' : ''}> Calentamiento</label>
    <label class="check"><input type="checkbox" data-${prefix}-cool="${i}" ${c.cooldown.on ? 'checked' : ''}> Enfriamiento</label></div>`;
}
const countStepper = (label, n, attr) => `<div class="count"><span>${label}</span>
  <button type="button" ${attr}="-1" aria-label="Quitar una serie" ${n <= 1 ? 'disabled' : ''}>−</button><b aria-live="polite">${n}</b><button type="button" ${attr}="1" aria-label="Agregar una serie">+</button></div>`;

// ================= Nueva sesión =================
// A session starts as a copy of its routine. Changes here never change the routine; at the end a dialog offers to.
function startSession(routineId) {
  const r = routineById(routineId);
  S.cur = { routineId, items: r.items.map((it) => sessionItem(clone(it))) };
  S.openEx = 0;
}
function sessionItem(it) {
  if (it.cardio) return { ...it, feel: null, cdone: {} };
  return { ...it, feel: null, done: it.sets.map(() => false) };
}
const curRoutine = () => routineById(S.cur.routineId);
function itemDone(it) {
  if (it.cardio) { const parts = cardioParts(it.cardio); return { done: parts.filter((p) => it.cdone[p.key]).length, total: parts.length }; }
  return { done: it.done.filter(Boolean).length, total: it.sets.length };
}

function renderNueva() {
  if (S.mock === 'empty') return emptyState('nueva', 'Todavía no hay rutinas. Importá el Excel o creá tus días en Rutinas.', 'Ir a Rutinas', '#rutinas');
  if (S.mock === 'loading') return loadingState('nueva', 'Cargando tu rutina…');
  if (!S.cur || !routineById(S.cur.routineId)) startSession(routineById(S.nextId) ? S.nextId : ROUTINES[0].id);
  const r = curRoutine(), idx = ROUTINES.indexOf(r);
  const last = HIST.find((s) => s.routineId === r.id), any = HIST[0];
  const nextNote = r.id === S.nextId ? 'Siguiente en la rotación' : 'Elegida por vos';
  const lastText = last ? `Última vez: ${shortDate(last.date)} (hace ${daysAgo(last.date)} días)`
    : any ? `Primera vez con esta rutina. Última sesión: ${shortDate(any.date)} (${esc(any.routine)})` : 'Primera sesión';
  let html = `<div class="day-head"><div><p class="day-name">${esc(r.name)}</p>
    <p class="muted">${nextNote} · ${idx + 1} de ${ROUTINES.length}<br>${lastText}</p></div>
    <button class="btn" type="button" id="change-day">Cambiar rutina</button></div>`;
  S.cur.items.forEach((it, i) => {
    const { done, total } = itemDone(it), open = S.openEx === i;
    const sum = done === total ? `✓ ${total}/${total}${it.feel ? ` · ${it.feel}` : ''}` : done ? `${done}/${total} hechas` : summaryOf(it);
    html += `<div class="ex"><button class="ex-head" type="button" aria-expanded="${open}" data-ex="${i}">
      <span class="ex-title">${esc(exName(it.ex))}</span><span class="ex-sum ${done === total ? 'done' : ''}">${esc(sum)}</span></button>`;
    if (open) html += it.cardio ? sessionCardioBody(it, i) : sessionStrengthBody(it, i);
    html += '</div>';
  });
  html += `<button class="btn wide" type="button" id="s-add" style="margin-top:8px">Agregar ejercicio a esta sesión</button>
    <button class="btn primary wide" type="button" id="finish" style="margin-top:16px">Terminar sesión</button>`;
  $('#v-nueva').innerHTML = html;
}
function summaryOf(it) {
  const kind = CAT[it.ex].kind;
  if (it.cardio) return `${it.cardio.sets.length} × ${num(it.cardio.sets[0].min)} min a ${num(it.cardio.sets[0].kmh)} km/h`;
  return `${it.sets.length} series · ${plateLabel(kind, it.sets[0]).text}`;
}
function feelGroup(i, feel) {
  return `<p id="feel-${i}" class="feel-q">¿Cómo estuvo este ejercicio?</p><div class="seg" role="group" aria-labelledby="feel-${i}">
    ${FEELS.map((f) => `<button type="button" data-feel="${i}:${f}" aria-pressed="${feel === f}">${f}</button>`).join('')}</div>`;
}
const holdHint = (i) => `<p class="muted hint" id="hold-${i}">Tocá una serie para marcarla o desmarcarla. Para cambiar los números, mantenela apretada 1 segundo (en la computadora, clic derecho).</p>`;
function plateHtml(i, key, kind, v, { done, current, quiet, label, short }) {
  const lab = plateLabel(kind, v);
  const cls = [done ? 'done' : '', current ? 'current' : '', quiet ? 'quiet' : ''].join(' ');
  const state = done ? '<span class="state">✓ Hecha</span>' : `<span class="unit">${current && !quiet ? 'Tocá al terminar' : esc(short || label)}</span>`;
  return `<button class="plate ${cls}" type="button" data-plate="${i}:${key}" aria-pressed="${done}" aria-describedby="hold-${i}" aria-label="${esc(label)}: ${esc(lab.text)}">
    <span class="big">${esc(lab.big)}</span>${lab.reps ? `<span class="reps">${esc(lab.reps)}</span>` : ''}${state}</button>`;
}
function lastLine(it) {
  const last = lastSessionWith(it.ex); if (!last) return '';
  const kind = CAT[it.ex].kind, sets = last.item.sets.filter((v) => v.part !== 'warmup' && v.part !== 'cooldown');
  return `<p class="muted last">La última vez (${shortDate(last.session.date)}): ${esc(sets.map((v) => shortValue(kind, v)).join(' · '))}</p>`;
}
function sessionStrengthBody(it, i) {
  const c = CAT[it.ex], current = it.done.indexOf(false);
  const notes = [c.means && `Peso: ${c.means}`, it.trial && 'Peso de prueba: primera vez con este ejercicio'].filter(Boolean);
  let html = `<div class="ex-body">${notes.map((t) => `<p class="note">${esc(t)}</p>`).join('')}${it.why ? `<p class="why">${esc(it.why)}</p>` : ''}
    <div class="plates" style="--n:${Math.min(it.sets.length, 4)}">`;
  it.sets.forEach((v, k) => { html += plateHtml(i, k, c.kind, v, { done: it.done[k], current: k === current, label: `Serie ${k + 1}` }); });
  html += `</div>${lastLine(it)}${holdHint(i)}${countStepper('Series de hoy', it.sets.length, `data-scount="${i}" data-d`)}`;
  html += feelGroup(i, it.feel);
  if (it.feel) html += `<p class="muted next">${esc(nextTargets(it.ex, it.sets, it.feel).preview)}</p>`;
  return html + `<button class="btn small" type="button" data-sremove="${i}">Quitar de esta sesión</button></div>`;
}
function sessionCardioBody(it, i) {
  const c = it.cardio, parts = cardioParts(c), current = parts.findIndex((p) => !it.cdone[p.key]);
  let html = `<div class="ex-body">${it.note ? `<p class="note">${esc(it.note)}</p>` : ''}${it.why ? `<p class="why">${esc(it.why)}</p>` : ''}
    <p class="note">Cada placa: velocidad en km/h y tiempo.</p><div class="plates" style="--n:${Math.min(parts.length, 4)}">`;
  parts.forEach((p, k) => { html += plateHtml(i, p.key, 'cardio', p.v, { done: !!it.cdone[p.key], current: k === current, quiet: p.quiet, label: p.label, short: p.short }); });
  html += `</div>${restLine(c, `data-srest="${i}"`)}${lastLine(it)}${holdHint(i)}${cardioControls(i, c, 's')}${countStepper('Series de hoy', c.sets.length, `data-scount="${i}" data-d`)}`;
  html += feelGroup(i, it.feel);
  if (it.feel) html += `<p class="muted next">${esc(nextTargets(it.ex, c.sets, it.feel).preview)}</p>`;
  return html + `<button class="btn small" type="button" data-sremove="${i}">Quitar de esta sesión</button></div>`;
}

let suppressPlateClick = false;
function onNuevaClick(e) {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'change-day') return openDayDialog();
  if (t.id === 'finish') return finishSession();
  if (t.id === 's-add') return openPicker((ex) => { S.cur.items.push(sessionItem(defaultItem(ex))); S.openEx = S.cur.items.length - 1; markPending(); render(); });
  if (t.dataset.ex) { const i = +t.dataset.ex; S.openEx = S.openEx === i ? -1 : i; return render(); }
  if (t.dataset.plate) {
    if (suppressPlateClick) { suppressPlateClick = false; return; }
    const [i, key] = t.dataset.plate.split(':'), it = S.cur.items[+i];
    if (it.cardio) it.cdone[key] = !it.cdone[key]; else it.done[+key] = !it.done[+key];
    return afterChange(+i);
  }
  if (t.dataset.feel) {
    const [i, f] = t.dataset.feel.split(':'), it = S.cur.items[+i];
    it.feel = it.feel === f ? null : f;
    return afterChange(+i);
  }
  if (t.dataset.scount) {
    const it = S.cur.items[+t.dataset.scount], d = +t.dataset.d;
    const sets = it.cardio ? it.cardio.sets : it.sets;
    if (d > 0) { sets.push({ ...sets[sets.length - 1] }); if (!it.cardio) it.done.push(false); }
    else if (sets.length > 1) { sets.pop(); if (!it.cardio) it.done.pop(); }
    markPending(); return render();
  }
  if (t.dataset.srest) { const it = S.cur.items[+t.dataset.srest]; return editCardioPart(it, 'rest', 'Descanso entre series', () => render()); }
  if (t.dataset.sremove) {
    const i = +t.dataset.sremove, removed = S.cur.items.splice(i, 1)[0];
    S.openEx = -1; render();
    toast(`${exName(removed.ex)}: quitado de esta sesión.`, { label: 'Deshacer', run: () => { S.cur.items.splice(i, 0, removed); S.openEx = i; render(); } });
  }
}
function onNuevaChange(e) {
  const t = e.target, i = t.dataset.sWarm ?? t.dataset.sCool; if (i == null) return;
  const c = S.cur.items[+i].cardio;
  if (t.dataset.sWarm != null) c.warmup.on = t.checked; else c.cooldown.on = t.checked;
  markPending(); render();
}
// After a change: when an exercise has all its sets done and an answer, open the next unfinished one.
function afterChange(i) {
  markPending();
  const it = S.cur.items[i], { done, total } = itemDone(it);
  if (done === total && it.feel) S.openEx = S.cur.items.findIndex((x) => { const d = itemDone(x); return d.done < d.total || !x.feel; });
  render();
}
function editCardioPart(it, key, title, after) {
  const v = cardioPart(it.cardio, key);
  openSetDialog({ title, sub: exName(it.ex), fields: fieldsFor('cardio', v), save: (o) => { v.kmh = o.kmh; v.min = o.min; markPending(); after(); } });
}
function openPlateEditor(plate) {
  const [i, key] = plate.dataset.plate.split(':'), it = S.cur.items[+i];
  if (it.cardio) {
    const part = cardioParts(it.cardio).find((p) => p.key === key);
    return editCardioPart(it, key, `${part.label}: lo que hiciste`, () => { it.cdone[key] = true; afterChange(+i); });
  }
  const k = +key, kind = CAT[it.ex].kind;
  openSetDialog({ title: `Serie ${k + 1}: lo que hiciste`, sub: exName(it.ex), fields: fieldsFor(kind, it.sets[k], CAT[it.ex].step),
    save: (o) => { it.sets[k] = { ...it.sets[k], ...o }; it.done[k] = true; afterChange(+i); } });
}

// Hold a plate for HOLD_MS to edit it. Moving the finger (a scroll) cancels the hold.
let hold = null;
function cancelHold() {
  if (!hold) return;
  clearTimeout(hold.timer); hold.plate.classList.remove('holding'); hold = null;
}
function onPlatePointerDown(e) {
  const plate = e.target.closest('[data-plate]');
  suppressPlateClick = false;
  if (!plate || e.button !== 0) return;
  cancelHold();
  plate.classList.add('holding');
  hold = { plate, x: e.clientX, y: e.clientY, timer: setTimeout(() => {
    plate.classList.remove('holding'); hold = null; suppressPlateClick = true;
    if (navigator.vibrate) navigator.vibrate(20);
    openPlateEditor(plate);
  }, HOLD_MS) };
}
function onPlatePointerMove(e) {
  if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > HOLD_MOVE_PX) cancelHold();
}
// Right click, the context-menu key and Shift+F10 open the editor at once. On touch, the hold timer does it.
function onPlateContextMenu(e) {
  const plate = e.target.closest('[data-plate]'); if (!plate) return;
  e.preventDefault();
  if (e.pointerType === 'touch') return;
  cancelHold();
  openPlateEditor(plate);
}

function openDayDialog() {
  $('#day-list').innerHTML = ROUTINES.map((r) => `<li><button class="item" type="button" data-day="${r.id}"><span class="grow"><span class="t">${esc(r.name)}</span>
    <span class="s">${plural(r.items.length, 'ejercicio', 'ejercicios')}</span></span>${r.id === S.nextId ? '<span class="tag">Siguiente</span>' : ''}</button></li>`).join('');
  $('#dlg-day').showModal();
}
$('#day-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-day]'); if (!b) return;
  $('#dlg-day').close();
  const marked = S.cur.items.some((it) => itemDone(it).done || it.feel);
  const go = () => { startSession(b.dataset.day); render(); };
  if (marked) confirmDialog({ title: '¿Cambiar de rutina?', text: 'Se pierde lo que marcaste en esta sesión.', yes: 'Cambiar de rutina', onYes: go });
  else go();
});

// ---------- finish: save the session, offer to update the routine, apply the progression ----------
function structureChanges() {
  const r = curRoutine(), cur = S.cur.items, changes = [];
  const inCur = (ex) => cur.find((x) => x.ex === ex), inRut = (ex) => r.items.find((x) => x.ex === ex);
  cur.forEach((it, pos) => { if (!inRut(it.ex)) changes.push({ text: `Agregar ${exName(it.ex)}`, apply: (rt) => rt.items.splice(Math.min(pos, rt.items.length), 0, routineCopy(it)) }); });
  r.items.forEach((it) => { if (!inCur(it.ex)) changes.push({ text: `Quitar ${exName(it.ex)}`, apply: (rt) => { rt.items = rt.items.filter((x) => x.ex !== it.ex); } }); });
  r.items.forEach((it) => {
    const c = inCur(it.ex); if (!c) return;
    const name = exName(it.ex);
    if (it.cardio) {
      const a = it.cardio, b = c.cardio;
      if (a.warmup.on !== b.warmup.on) changes.push({ text: `${name}: ${b.warmup.on ? 'agregar' : 'quitar'} el calentamiento`, apply: (rt) => { rt.items.find((x) => x.ex === it.ex).cardio.warmup = clone(b.warmup); } });
      if (a.cooldown.on !== b.cooldown.on) changes.push({ text: `${name}: ${b.cooldown.on ? 'agregar' : 'quitar'} el enfriamiento`, apply: (rt) => { rt.items.find((x) => x.ex === it.ex).cardio.cooldown = clone(b.cooldown); } });
      if (a.sets.length !== b.sets.length) changes.push({ text: `${name}: de ${a.sets.length} a ${plural(b.sets.length, 'serie', 'series')}`, apply: (rt) => { rt.items.find((x) => x.ex === it.ex).cardio.sets = clone(b.sets); } });
    } else if (it.sets.length !== c.sets.length) {
      changes.push({ text: `${name}: de ${it.sets.length} a ${plural(c.sets.length, 'serie', 'series')}`, apply: (rt) => { rt.items.find((x) => x.ex === it.ex).sets = clone(c.sets); } });
    }
  });
  return changes;
}
function routineCopy(it) {
  const { feel, done, cdone, ...rest } = clone(it);
  return { ...rest, uid: uid(), trial: false, why: '' };
}
let pendingChanges = [];
function finishSession() {
  const any = S.cur.items.some((it) => itemDone(it).done);
  if (!any) return toast('Marcá al menos una serie antes de terminar.');
  pendingChanges = structureChanges();
  if (!pendingChanges.length) return completeSession([]);
  $('#upd-name').textContent = curRoutine().name;
  $('#upd-list').innerHTML = pendingChanges.map((c, k) => `<li><label class="check"><input type="checkbox" value="${k}" checked> ${esc(c.text)}</label></li>`).join('');
  $('#dlg-update').returnValue = '';
  $('#dlg-update').showModal();
}
$('#dlg-update').addEventListener('close', () => {
  const update = $('#dlg-update').returnValue === 'update';
  const chosen = update ? [...document.querySelectorAll('#upd-list input:checked')].map((i) => pendingChanges[+i.value]) : [];
  completeSession(chosen);
});
function completeSession(chosen) {
  const r = curRoutine();
  HIST.unshift({ id: `n${Date.now()}`, date: '2026-12-11', routine: r.name, routineId: r.id,
    items: S.cur.items.map(sessionRecordItem).filter((x) => x.sets.length) });
  chosen.forEach((c) => c.apply(r));
  for (const it of S.cur.items) {
    const target = r.items.find((x) => x.ex === it.ex); if (!target) continue;
    if (it.cardio) {
      const base = target.cardio.sets.map((v, k) => it.cardio.sets[k] || v);
      const next = nextTargets(it.ex, base, it.feel);
      target.cardio.sets = next.sets; target.why = next.why;
    } else {
      const base = target.sets.map((v, k) => it.sets[k] || v);
      const next = nextTargets(it.ex, base, it.feel);
      target.sets = next.sets; target.why = next.why; target.trial = false;
    }
  }
  const idx = ROUTINES.indexOf(r);
  S.nextId = ROUTINES[(idx + 1) % ROUTINES.length].id;
  S.cur = null; markPending();
  toast(chosen.length ? `Sesión guardada y rutina ${r.name} actualizada.` : 'Sesión guardada. Ya está en Registro.');
  render();
}
function sessionRecordItem(it) {
  const name = exName(it.ex);
  if (it.cardio) {
    const sets = cardioParts(it.cardio).filter((p) => it.cdone[p.key])
      .map((p) => ({ kmh: p.v.kmh, min: p.v.min, part: p.key === 'w' ? 'warmup' : p.key === 'c' ? 'cooldown' : 'work' }));
    return { ex: it.ex, name, feel: it.feel, sets };
  }
  return { ex: it.ex, name, feel: it.feel, sets: it.sets.filter((_, k) => it.done[k]).map((v) => ({ ...v })) };
}

// ================= Registro =================
const PART_NAMES = { warmup: 'Calentamiento', work: 'Serie', cooldown: 'Enfriamiento' };
function renderRegistro() {
  if (S.mock === 'empty' || !HIST.length) return emptyState('registro', 'Todavía no hay sesiones. Empezá una en Nueva sesión.', 'Ir a Nueva sesión', '#nueva');
  if (S.mock === 'loading') return loadingState('registro', 'Cargando sesiones…');
  const el = $('#v-registro');
  let html = '';
  if (S.mock === 'error') html += `<div class="status err" role="alert"><p class="err-t">No se pudieron leer las sesiones de la computadora.</p>
    <p class="muted">Las de este celular están a salvo. Las de la computadora aparecen cuando la lectura vuelva a andar.</p>
    <button class="btn" type="button" id="retry">Reintentar</button></div>`;
  if (S.regDetail) {
    const s = HIST.find((x) => x.id === S.regDetail);
    if (!s) { S.regDetail = null; return renderRegistro(); }
    html += `<button class="btn back" type="button" id="reg-back">Volver al registro</button>
      <p class="day-name">${esc(s.routine)}</p><p class="muted">${shortDate(s.date)} ${dateOf(s.date).getFullYear()} · nombre de la rutina ese día</p>
      <p class="muted">Tocá una serie para corregirla.</p>`;
    s.items.forEach((x, i) => {
      const kind = CAT[x.ex].kind;
      html += `<h2>${esc(x.name)}</h2>${x.feel ? `<p class="muted">Cómo estuvo: ${esc(x.feel)}</p>` : ''}<table class="set-table"><thead><tr><th scope="col">Serie</th><th scope="col">Lo que hiciste</th></tr></thead><tbody>`;
      let n = 0;
      x.sets.forEach((v, k) => {
        const label = kind === 'cardio' && v.part !== 'work' ? PART_NAMES[v.part] : `${++n}`;
        html += `<tr><td>${label}</td><td class="num"><button class="set-btn" type="button" data-rs="${i}:${k}">${esc(plateLabel(kind, v).text)}</button></td></tr>`;
      });
      html += '</tbody></table>';
    });
    html += `<button class="btn danger wide" type="button" id="reg-del" style="margin-top:16px">Borrar sesión</button>`;
    el.innerHTML = html; return;
  }
  let month = '';
  html += '<ul class="list">';
  for (const s of HIST.slice(0, S.regLimit)) {
    const d = dateOf(s.date), m = `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    if (m !== month) { html += `</ul><h2>${m[0].toUpperCase() + m.slice(1)}</h2><ul class="list">`; month = m; }
    const strength = s.items.filter((x) => CAT[x.ex].kind !== 'cardio'), cardio = s.items.filter((x) => CAT[x.ex].kind === 'cardio');
    const nSets = strength.reduce((a, x) => a + x.sets.length, 0);
    const parts = [plural(strength.length, 'ejercicio', 'ejercicios'), plural(nSets, 'serie', 'series'), ...cardio.map((x) => x.name)];
    html += `<li><button class="item" type="button" data-session="${s.id}"><span class="grow"><span class="t">${esc(s.routine)}</span>
      <span class="s">${esc(parts.join(' · '))}</span></span><span class="s">${shortDate(s.date)}</span></button></li>`;
  }
  html += '</ul>';
  if (HIST.length > S.regLimit) html += `<button class="btn wide" type="button" id="reg-more" style="margin-top:12px">Ver ${Math.min(40, HIST.length - S.regLimit)} sesiones más</button>`;
  el.innerHTML = html;
}
function onRegistroClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'retry') { S.mock = 'ok'; $('#mock-state').value = 'ok'; return render(); }
  if (b.id === 'reg-more') { S.regLimit += 40; return render(); }
  if (b.dataset.session) { S.regDetail = b.dataset.session; window.scrollTo(0, 0); return render(); }
  if (b.id === 'reg-back') { S.regDetail = null; return render(); }
  if (b.id === 'reg-del') {
    return confirmDialog({ title: '¿Borrar esta sesión?', text: 'Se borra del celular y de la computadora en la próxima sincronización.', yes: 'Borrar sesión',
      onYes: () => { HIST = HIST.filter((x) => x.id !== S.regDetail); S.regDetail = null; markPending(); toast('Sesión borrada.'); render(); } });
  }
  if (b.dataset.rs) {
    const [i, k] = b.dataset.rs.split(':').map(Number), s = HIST.find((x) => x.id === S.regDetail), x = s.items[i], kind = CAT[x.ex].kind;
    openSetDialog({ title: 'Corregir serie', sub: x.name, fields: fieldsFor(kind, x.sets[k], CAT[x.ex].step),
      save: (o) => { x.sets[k] = { ...x.sets[k], ...o }; markPending(); toast('Serie corregida.'); render(); } });
  }
}

// ================= Evolución =================
// One row per exercise (an exercise in two routines shows once, with both names).
function metricsFor(kind) {
  if (kind === 'cardio') return [
    { name: 'Velocidad máxima', unit: 'km/h', of: (sets) => Math.max(...sets.map((v) => v.kmh)) },
    { name: 'Minutos de trabajo', unit: 'min', of: (sets) => sets.reduce((a, v) => a + v.min, 0) }];
  if (kind === 'time') return [{ name: 'Mejor serie', unit: 's', of: (sets) => Math.max(...sets.map((v) => v.seconds)) }];
  if (kind === 'bw') return [
    { name: 'Repeticiones en total', unit: 'reps', of: (sets) => sets.reduce((a, v) => a + v.reps, 0) },
    { name: 'Mejor serie', unit: 'reps', of: (sets) => Math.max(...sets.map((v) => v.reps)) }];
  return [
    { name: 'Peso máximo', unit: 'kg', of: (sets) => Math.max(...sets.map((v) => v.kg)) },
    { name: 'Volumen (kg × reps)', unit: 'kg', of: (sets) => sets.reduce((a, v) => a + v.kg * v.reps, 0) }];
}
function sessionsOf(ex) {
  const out = [];
  for (const s of HIST) {
    const it = s.items.find((x) => x.ex === ex); if (!it) continue;
    const sets = it.sets.filter((v) => !v.part || v.part === 'work');
    if (sets.length) out.push({ date: s.date, routine: s.routine, sets, all: it.sets });
  }
  return out.reverse();   // oldest first
}
const periodDays = () => PERIODS.find((p) => p[0] === S.period)[2];
const periodWords = () => ({ '3m': 'en 3 meses', '1a': 'en 1 año', todo: 'desde el inicio' })[S.period];
function inPeriod(points) { const d = periodDays(); return points.filter((p) => daysAgo(p.date) <= d); }
const fmtUnit = (v, unit) => `${num(v)} ${unit}`;
function changeText(first, last, unit) {
  const diff = Math.round((last - first) * 100) / 100;
  if (!diff) return `igual ${periodWords()}`;
  return `${diff > 0 ? '▲ +' : '▼ −'}${num(Math.abs(diff))} ${unit} ${periodWords()}`;
}

function renderEvolucion() {
  if (S.mock === 'empty' || !HIST.length) return emptyState('evolucion', 'Todavía no hay datos. El gráfico de un ejercicio aparece cuando tiene dos sesiones.');
  if (S.mock === 'loading') return loadingState('evolucion', 'Cargando el historial…');
  if (S.evoDetail) return renderEvoDetail();
  const periods = `<div class="periods" role="group" aria-label="Período">${PERIODS.map(([k, t]) => `<button type="button" data-period="${k}" aria-pressed="${S.period === k}">${t}</button>`).join('')}</div>`;
  const chips = [['rut', 'En rutinas'], ['all', 'Todos'], ...ROUTINES.map((r) => [r.id, r.name])];
  $('#v-evolucion').innerHTML = `<div class="field"><label for="evo-q">Buscar ejercicio</label><input id="evo-q" type="search" autocomplete="off" value="${esc(S.evoQuery)}"></div>
    <div class="chips" role="group" aria-label="Mostrar">${chips.map(([k, t]) => `<button type="button" data-filter="${k}" aria-pressed="${S.evoFilter === k}">${esc(t)}</button>`).join('')}</div>
    ${periods}<p class="muted">Cada fila: el último valor y el cambio en el período elegido. El mismo período para todos, así se comparan.</p><div id="evo-list"></div>`;
  renderEvoList();
}
function renderEvoList() {
  const q = fold(S.evoQuery.trim());
  const rows = Object.values(CAT).map((c) => ({ c, pts: sessionsOf(c.id), rut: routinesUsing(c.id) }))
    .filter(({ c, pts, rut }) => (pts.length || rut.length)
      && (!q || fold(c.name).includes(q) || c.sheet.some((n) => fold(n).includes(q)))
      && (S.evoFilter === 'all' || (S.evoFilter === 'rut' ? rut.length : rut.some((r) => r.id === S.evoFilter))))
    .sort((a, b) => (b.pts.at(-1)?.date || '').localeCompare(a.pts.at(-1)?.date || ''));
  const row = ({ c, pts, rut }) => {
    const m = metricsFor(c.kind)[0], per = inPeriod(pts).map((p) => ({ ...p, v: m.of(p.sets) }));
    const lastAll = pts.at(-1);
    const right = per.length ? `<span class="v">${fmtUnit(per.at(-1).v, m.unit)}</span><span class="s">${per.length > 1 ? changeText(per[0].v, per.at(-1).v, m.unit) : '1 sesión'}</span>`
      : `<span class="s">${lastAll ? `Sin sesiones ${periodWords().replace('en ', 'en los últimos ').replace('desde el inicio', '')}` : 'Nunca registrado'}</span>`;
    return `<li><button class="item" type="button" data-evo="${c.id}"><span class="grow"><span class="t">${esc(c.name)}</span>
      <span class="s">${rut.length ? esc(rut.map((r) => r.name).join(' · ')) : 'Fuera de las rutinas'}${lastAll ? ` · última vez ${longDate(lastAll.date)}` : ''}</span></span>
      <span class="right">${right}</span></button></li>`;
  };
  const inR = rows.filter((x) => x.rut.length), outR = rows.filter((x) => !x.rut.length);
  let html = '';
  if (inR.length) html += `<h2>En tus rutinas (${inR.length})</h2><ul class="list">${inR.map(row).join('')}</ul>`;
  if (outR.length) html += `<h2>Fuera de las rutinas (${outR.length})</h2><ul class="list">${outR.map(row).join('')}</ul>`;
  $('#evo-list').innerHTML = html || '<p class="muted">Ningún ejercicio coincide con la búsqueda.</p>';
}
function renderEvoDetail() {
  const c = CAT[S.evoDetail], ms = metricsFor(c.kind), m = ms[Math.min(S.evoMetric, ms.length - 1)];
  const pts = inPeriod(sessionsOf(c.id)).map((p) => ({ ...p, v: m.of(p.sets) }));
  const rut = routinesUsing(c.id);
  let html = `<button class="btn back" type="button" id="evo-back">Volver a la lista</button>
    <p class="day-name" style="font-size:24px">${esc(c.name)}</p>
    <p class="muted">${rut.length ? `En: ${esc(rut.map((r) => r.name).join(', '))}` : 'Fuera de las rutinas'}${c.sheet.length && c.sheet[0].trim() !== c.name ? ` · En el Excel: ${esc(c.sheet[0].trim())}` : ''}${c.means ? ` · Peso: ${esc(c.means)}` : ''}</p>
    ${ms.length > 1 ? `<div class="seg two" role="group" aria-label="Medida">${ms.map((x, k) => `<button type="button" data-metric="${k}" aria-pressed="${m === x}">${esc(x.name)}</button>`).join('')}</div>` : ''}
    <div class="periods" role="group" aria-label="Período">${PERIODS.map(([k, t]) => `<button type="button" data-period="${k}" aria-pressed="${S.period === k}">${t}</button>`).join('')}</div>`;
  if (!pts.length) {
    html += `<div class="chart"><p class="muted">No hay sesiones de este ejercicio ${periodWords().replace('desde el inicio', '')}. Elegí un período más largo.</p></div>`;
  } else {
    const a = pts[0], b = pts.at(-1);
    html += `<p class="summary">${pts.length > 1 ? `Al inicio: <b>${fmtUnit(a.v, m.unit)}</b> (${longDate(a.date)}) · Ahora: <b>${fmtUnit(b.v, m.unit)}</b> (${longDate(b.date)}) · <b>${changeText(a.v, b.v, m.unit).replace(periodWords(), '').trim()}</b>${a.v ? ` (${b.v >= a.v ? '+' : '−'}${num(Math.abs(Math.round((b.v - a.v) / a.v * 100)))} %)` : ''}`
      : `Una sola sesión: <b>${fmtUnit(b.v, m.unit)}</b> (${longDate(b.date)})`}</p>
      <div class="chart"><p class="chart-t">${esc(m.name)} de cada sesión (${esc(m.unit)})</p>${chartSvg(pts, m, c.name)}
      ${pts.some((p, k) => k && (dateOf(p.date) - dateOf(pts[k - 1].date)) / DAY_MS > BREAK_DAYS) ? '<p class="muted legend-line">Línea punteada: más de 3 semanas sin hacer este ejercicio.</p>' : ''}
      <p class="muted legend-line">Tocá un punto para ver esa sesión.</p><div id="evo-point" aria-live="polite">${pointInfo(pts, c.kind)}</div></div>`;
    html += `<h2>Sesiones del período (${pts.length})</h2><ul class="list">${pts.slice().reverse().map((p) => `<li class="item"><span class="grow"><span class="t">${shortDate(p.date)} ${dateOf(p.date).getFullYear()}</span>
      <span class="s">${esc(p.routine)} · ${esc(p.sets.map((v) => shortValue(c.kind, v)).join(' · '))}</span></span><span class="v">${fmtUnit(p.v, m.unit)}</span></li>`).join('')}</ul>`;
  }
  $('#v-evolucion').innerHTML = html;
}
function pointInfo(pts, kind) {
  const p = pts[S.evoPoint]; if (!p) return '';
  return `<div class="info"><b>${shortDate(p.date)} ${dateOf(p.date).getFullYear()}</b> · ${esc(p.routine)}<br>${esc(p.sets.map((v) => shortValue(kind, v)).join(' · '))}</div>`;
}
// "Nice" tick step: 1, 2, 2.5 or 5 times a power of ten.
function niceStep(span, count) {
  const raw = span / count, p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((f) => f * p).find((s) => s >= raw);
}
function chartSvg(pts, m, exLabel) {
  const W = 340, H = 220, L = 58, R = 12, T = 10, B = 28;
  const days = periodDays();
  const x1 = TODAY.getTime(), x0 = days < 1e5 ? x1 - days * DAY_MS : dateOf(pts[0].date).getTime() - 7 * DAY_MS;
  const vs = pts.map((p) => p.v);
  let lo = Math.min(...vs), hi = Math.max(...vs);
  const step = niceStep(Math.max(hi - lo, Math.abs(hi) * 0.1, 1), 4);
  let y0 = Math.floor(lo / step) * step; if (y0 === lo && y0 > 0) y0 -= step;   // gap below the lowest point (ONS)
  let y1 = Math.ceil(hi / step) * step; if (y1 === hi) y1 += step;
  y0 = Math.max(0, y0);
  const X = (t) => L + ((t - x0) / (x1 - x0)) * (W - L - R), Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  let g = '';
  for (let v = y0; v <= y1 + 1e-9; v += step) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${num(v)} ${esc(m.unit)}</text>`;
  // x ticks: month starts (3 months: every month; 1 year: every 3 months; all: every January)
  const every = days <= 92 ? 1 : days <= 366 ? 3 : 12;
  const d = new Date(x0); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getTime() <= x1) {
    if (d.getMonth() % every === 0) {
      const label = every === 12 ? `${d.getFullYear()}` : d.getMonth() === 0 || every === 3 ? `${mon(d)} ${String(d.getFullYear()).slice(2)}` : mon(d);
      g += `<line class="tick" x1="${X(d.getTime()).toFixed(1)}" x2="${X(d.getTime()).toFixed(1)}" y1="${H - B}" y2="${H - B + 4}"/><text x="${X(d.getTime()).toFixed(1)}" y="${H - 8}" text-anchor="middle">${label}</text>`;
    }
    d.setMonth(d.getMonth() + 1);
  }
  g += `<line class="axis" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>`;
  const P = pts.map((p) => [X(dateOf(p.date).getTime()), Y(p.v)]);
  for (let k = 1; k < P.length; k++) {
    const gap = (dateOf(pts[k].date) - dateOf(pts[k - 1].date)) / DAY_MS > BREAK_DAYS;
    g += `<line class="${gap ? 'line gap' : 'line'}" x1="${P[k - 1][0].toFixed(1)}" y1="${P[k - 1][1].toFixed(1)}" x2="${P[k][0].toFixed(1)}" y2="${P[k][1].toFixed(1)}"/>`;
  }
  P.forEach(([x, y], k) => { g += `<circle class="dot${k === S.evoPoint ? ' sel' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${k === S.evoPoint ? 6 : 3.5}"/>`; });
  const a = pts[0], b = pts.at(-1);
  const label = `${m.name} de ${exLabel}: ${pts.length > 1 ? `de ${fmtUnit(a.v, m.unit)} (${longDate(a.date)}) a ${fmtUnit(b.v, m.unit)} (${longDate(b.date)})` : `${fmtUnit(b.v, m.unit)} (${longDate(b.date)})`}, ${plural(pts.length, 'sesión', 'sesiones')}.`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}" data-x0="${x0}" data-x1="${x1}" data-l="${L}" data-r="${R}" data-w="${W}">${g}</svg>`;
}
function onEvolucionClick(e) {
  const svg = e.target.closest('.chart svg');
  if (svg) {
    const box = svg.getBoundingClientRect(), x = ((e.clientX - box.left) / box.width) * Number(svg.dataset.w);
    const circles = [...svg.querySelectorAll('circle')];
    let best = 0, bestD = Infinity;
    circles.forEach((c, k) => { const dx = Math.abs(Number(c.getAttribute('cx')) - x); if (dx < bestD) { bestD = dx; best = k; } });
    S.evoPoint = best; return renderEvoDetail();
  }
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.evo) { S.evoDetail = b.dataset.evo; S.evoMetric = 0; S.evoPoint = null; window.scrollTo(0, 0); return render(); }
  if (b.id === 'evo-back') { S.evoDetail = null; return render(); }
  if (b.dataset.period) { S.period = b.dataset.period; S.evoPoint = null; return render(); }
  if (b.dataset.metric) { S.evoMetric = +b.dataset.metric; return render(); }
  if (b.dataset.filter) { S.evoFilter = b.dataset.filter; return render(); }
}

// ================= Rutinas (the editing tab) =================
function renderRutinas() {
  if (S.mock === 'empty') return emptyState('rutinas', 'Todavía no hay rutinas. Importá el plan desde el Excel o creá una rutina nueva.');
  if (S.mock === 'loading') return loadingState('rutinas', 'Cargando rutinas…');
  if (S.rutDetail && routineById(S.rutDetail)) return renderRoutineEditor(routineById(S.rutDetail));
  S.rutDetail = null;
  $('#v-rutinas').innerHTML = `<p class="muted">La lista va en el orden de la rotación: después de la última se vuelve a la primera. Para cambiar el orden, arrastrá el ícono de puntos.</p>
    <ul class="list" data-sort="routines">${ROUTINES.map((r, i) => `<li class="sort-row" data-sort-id="${r.id}">
      <button class="handle" type="button" aria-label="Mover ${esc(r.name)}. Flechas arriba y abajo para moverla.">${handleSvg}</button>
      <button class="item" type="button" data-rut="${r.id}"><span class="grow"><span class="t">${i + 1}. ${esc(r.name)}</span>
      <span class="s">${esc(routineSummary(r))}</span></span>${r.id === S.nextId ? '<span class="tag">Siguiente</span>' : ''}</button></li>`).join('')}</ul>
    <button class="btn wide" type="button" id="rut-new" style="margin-top:12px">Nueva rutina</button>`;
}
function routineSummary(r) {
  const strength = r.items.filter((it) => !it.cardio).length, cardio = r.items.filter((it) => it.cardio).map((it) => exName(it.ex));
  return [plural(strength, 'ejercicio', 'ejercicios'), ...(cardio.length ? cardio : ['sin cardio'])].join(' · ');
}
function renderRoutineEditor(r) {
  let html = `<button class="btn back" type="button" id="rut-back">Volver a rutinas</button>
    <div class="field"><label for="rut-name">Nombre de la rutina</label><input id="rut-name" value="${esc(r.name)}" autocomplete="off"></div>
    <p class="muted">Los cambios se guardan solos y valen desde la próxima sesión. Las sesiones pasadas no cambian. Para cambiar el orden, arrastrá el ícono de puntos.</p>
    <ul class="list" data-sort="items">`;
  r.items.forEach((it, i) => {
    const c = CAT[it.ex];
    html += `<li class="sort-row" data-sort-id="${it.uid}"><button class="handle" type="button" aria-label="Mover ${esc(c.name)}. Flechas arriba y abajo para moverlo.">${handleSvg}</button>
      <div class="ex edit"><div class="ex-body"><div class="edit-head"><p class="t">${esc(c.name)}</p>
      <button class="btn small" type="button" data-redit="${i}">Editar ejercicio</button><button class="btn small" type="button" data-rremove="${i}">Quitar</button></div>`;
    if (it.cardio) {
      const parts = cardioParts(it.cardio);
      html += `<p class="note">Cada placa: velocidad en km/h y tiempo. Tocá una para cambiarla.</p><div class="plates" style="--n:${Math.min(parts.length, 4)}">
        ${parts.map((p) => `<button class="plate ${p.quiet ? 'quiet' : ''}" type="button" data-rt="${i}:${p.key}" aria-label="${esc(p.label)}: ${esc(plateLabel('cardio', p.v).text)}. Tocá para cambiarla.">
        <span class="big">${num(p.v.kmh)}</span><span class="reps">${num(p.v.min)} min</span><span class="unit">${esc(p.short || p.label)}</span></button>`).join('')}</div>
        ${restLine(it.cardio, `data-rrest="${i}"`)}${cardioControls(i, it.cardio, 'r')}${countStepper('Series', it.cardio.sets.length, `data-rcount="${i}" data-d`)}`;
    } else {
      html += `<p class="note">${c.kind === 'kg' ? `Sube de a ${num(c.step)} kg${c.means ? ` · ${esc(c.means)}` : ''}` : esc(c.means || KIND_NAMES[c.kind])}</p>
        <div class="plates" style="--n:${Math.min(it.sets.length, 4)}">${it.sets.map((v, k) => `<button class="plate" type="button" data-rt="${i}:${k}" aria-label="Objetivo de la serie ${k + 1}: ${esc(plateLabel(c.kind, v).text)}. Tocá para cambiarlo.">
        <span class="big">${esc(plateLabel(c.kind, v).big)}</span>${plateLabel(c.kind, v).reps ? `<span class="reps">${esc(plateLabel(c.kind, v).reps)}</span>` : ''}<span class="unit">Serie ${k + 1}</span></button>`).join('')}</div>
        ${countStepper('Series', it.sets.length, `data-rcount="${i}" data-d`)}`;
    }
    html += '</div></div></li>';
  });
  html += `</ul><button class="btn wide" type="button" id="rut-add" style="margin-top:12px">Agregar ejercicio</button>
    <button class="btn danger wide" type="button" id="rut-del" style="margin-top:24px">Borrar rutina</button>`;
  $('#v-rutinas').innerHTML = html;
}
function onRutinasClick(e) {
  const b = e.target.closest('button'); if (!b || b.classList.contains('handle')) return;
  if (b.dataset.rut) { S.rutDetail = b.dataset.rut; window.scrollTo(0, 0); return render(); }
  if (b.id === 'rut-back') { S.rutDetail = null; return render(); }
  if (b.id === 'rut-new') {
    let n = 1; while (ROUTINES.some((r) => r.name === `Rutina nueva${n > 1 ? ` ${n}` : ''}`)) n++;
    const r = { id: `r${Date.now()}`, name: `Rutina nueva${n > 1 ? ` ${n}` : ''}`, items: [] };
    ROUTINES.push(r); S.rutDetail = r.id; markPending(); render();
    $('#rut-name').focus(); $('#rut-name').select(); return;
  }
  const r = routineById(S.rutDetail); if (!r) return;
  if (b.id === 'rut-add') return openPicker((ex) => { r.items.push(defaultItem(ex)); markPending(); render(); toast(`${exName(ex)}: agregado a ${r.name}.`); });
  if (b.id === 'rut-del') {
    return confirmDialog({ title: `¿Borrar la rutina ${r.name}?`, text: 'Las sesiones pasadas conservan su nombre y sus series.', yes: 'Borrar rutina',
      onYes: () => {
        if (ROUTINES.length === 1) { toast('Tiene que quedar al menos una rutina.'); return; }
        const i = ROUTINES.indexOf(r); ROUTINES.splice(i, 1);
        if (S.nextId === r.id) S.nextId = ROUTINES[i % ROUTINES.length].id;
        if (S.cur && S.cur.routineId === r.id) S.cur = null;
        S.rutDetail = null; markPending(); render(); toast(`Rutina ${r.name} borrada.`);
      } });
  }
  if (b.dataset.redit) return openExerciseForm(r.items[+b.dataset.redit].ex);
  if (b.dataset.rremove) {
    const i = +b.dataset.rremove, removed = r.items.splice(i, 1)[0];
    markPending(); render();
    return toast(`${exName(removed.ex)}: quitado de ${r.name}.`, { label: 'Deshacer', run: () => { r.items.splice(i, 0, removed); render(); } });
  }
  if (b.dataset.rcount) {
    const it = r.items[+b.dataset.rcount], sets = it.cardio ? it.cardio.sets : it.sets;
    if (+b.dataset.d > 0) sets.push({ ...sets[sets.length - 1] }); else if (sets.length > 1) sets.pop();
    markPending(); return render();
  }
  if (b.dataset.rrest) { const it = r.items[+b.dataset.rrest]; return editCardioPart(it, 'rest', 'Descanso entre series', () => render()); }
  if (b.dataset.rt) {
    const [i, key] = b.dataset.rt.split(':'), it = r.items[+i];
    if (it.cardio) {
      const part = cardioParts(it.cardio).find((p) => p.key === key);
      return editCardioPart(it, key, `Objetivo: ${part.label}`, () => { toast('Objetivo guardado. Vale desde la próxima sesión.'); render(); });
    }
    const k = +key, kind = CAT[it.ex].kind;
    openSetDialog({ title: `Objetivo de la serie ${k + 1}`, sub: exName(it.ex), fields: fieldsFor(kind, it.sets[k], CAT[it.ex].step),
      save: (o) => { it.sets[k] = { ...it.sets[k], ...o }; markPending(); toast('Objetivo guardado. Vale desde la próxima sesión.'); render(); } });
  }
}
function onRutinasChange(e) {
  const t = e.target, r = routineById(S.rutDetail); if (!r) return;
  if (t.id === 'rut-name') {
    const name = t.value.trim();
    if (!name) { t.value = r.name; return toast('La rutina necesita un nombre.'); }
    if (name === r.name) return;
    r.name = name; markPending();
    toast(HIST.some((s) => s.routineId === r.id) ? 'Nombre guardado. Las sesiones pasadas conservan el nombre anterior.' : 'Nombre guardado.');
    return;
  }
  const i = t.dataset.rWarm ?? t.dataset.rCool; if (i == null) return;
  const c = r.items[+i].cardio;
  if (t.dataset.rWarm != null) c.warmup.on = t.checked; else c.cooldown.on = t.checked;
  markPending(); render();
}

// ================= Músculos =================
// A set counts 1 for each main muscle and 0.5 for each secondary muscle. Cardio does not count.
function addSets(acc, ex, n) {
  const m = CAT[ex].muscles;
  if (CAT[ex].kind === 'cardio') return;
  m.p.forEach((x) => { acc[x] = (acc[x] || 0) + n; });
  m.s.forEach((x) => { acc[x] = (acc[x] || 0) + 0.5 * n; });
}
function weekSets() {
  const from = isoDaysAgo(7), acc = {}, users = {};
  for (const s of HIST) {
    if (s.date < from) continue;
    for (const it of s.items) { addSets(acc, it.ex, it.sets.length); noteUsers(users, it.ex, `${it.sets.length} series el ${shortDate(s.date)}`); }
  }
  return { acc, users };
}
function rotationSets(routines) {
  const acc = {}, users = {};
  for (const r of routines) for (const it of r.items) {
    if (it.cardio) continue;
    addSets(acc, it.ex, it.sets.length); noteUsers(users, it.ex, `${r.name}, ${it.sets.length} series`);
  }
  return { acc, users };
}
function noteUsers(users, ex, where) {
  const m = CAT[ex].muscles;
  if (CAT[ex].kind === 'cardio') return;
  m.p.forEach((x) => { (users[x] ||= []).push({ ex, role: 'principal', where }); });
  m.s.forEach((x) => { (users[x] ||= []).push({ ex, role: 'secundario', where }); });
}
function musFlag(v) {
  if (!v) return { cls: 'none', text: 'Sin trabajo' };
  if (v < S.lowSets) return { cls: 'low', text: 'Poco' };
  return null;
}
function renderMusculos() {
  if (S.mock === 'empty') return emptyState('musculos', 'No hay sesiones en los últimos 7 días. El mapa se completa cuando registrás series.');
  if (S.mock === 'loading') return loadingState('musculos', 'Calculando las series por músculo…');
  const mode = S.musMode, all = Object.keys(DATA.muscleNames);
  const data = mode === 'week' ? weekSets() : mode === 'all' ? rotationSets(ROUTINES) : rotationSets([routineById(S.musDay) || ROUTINES[0]]);
  const sets = data.acc, max = Math.max(1, ...Object.values(sets));
  const r = routineById(S.musDay) || ROUTINES[0];
  const role = (id) => (data.users[id] || []).some((u) => u.role === 'principal') ? 'principal' : (data.users[id] || []).length ? 'secundario' : null;
  const fill = (id) => {
    if (mode === 'day') return role(id) === 'principal' ? '#f2f2f2' : role(id) ? '#8a8a8a' : '#3c3c3c';
    const v = sets[id] || 0; if (!v) return '#3c3c3c'; const g = Math.round(70 + (v / max) * 172); return `rgb(${g},${g},${g})`;
  };
  let html = `<div class="seg" role="group" aria-label="Vista">
    ${[['all', 'Todas las rutinas'], ['day', 'Por rutina'], ['week', 'Últimos 7 días']].map(([k, t]) => `<button type="button" data-mode="${k}" aria-pressed="${mode === k}">${t}</button>`).join('')}</div>`;
  if (mode === 'all') {
    const none = all.filter((id) => !sets[id]), low = all.filter((id) => sets[id] && sets[id] < S.lowSets);
    html += `<p class="muted">Series por músculo en una rotación completa (todas las rutinas una vez). Principal = 1 serie, secundario = 0,5. El cardio no cuenta.</p>
      <div class="status ${none.length || low.length ? 'warnbox' : ''}"><p><b>${none.length ? `${plural(none.length, 'músculo sin trabajo', 'músculos sin trabajo')}` : 'Ningún músculo sin trabajo'}</b>${low.length ? ` · <b>${plural(low.length, 'músculo', 'músculos')} con poco</b> (menos de ${S.lowSets} series)` : ''}.</p>
      ${none.length ? `<p class="muted">Sin trabajo: ${esc(none.map(muscleName).join(', '))}.</p>` : ''}<p class="muted">El límite se cambia en Ajustes.</p></div>`;
  } else if (mode === 'week') {
    html += `<p class="muted">Series de tu historial del ${longDate(isoDaysAgo(7))} al ${longDate(isoDaysAgo(1))}. Principal = 1 serie, secundario = 0,5. El cardio no cuenta.</p>`;
  } else {
    html += `<div class="chips" role="group" aria-label="Rutina">${ROUTINES.map((x) => `<button type="button" data-mday="${x.id}" aria-pressed="${r.id === x.id}">${esc(x.name)}</button>`).join('')}</div>`;
  }
  html += `<div class="bodies"><figure><svg viewBox="0 0 260 520" aria-label="Frente">${DATA.svgFront}</svg><figcaption>Frente</figcaption></figure>
    <figure><svg viewBox="0 0 260 520" aria-label="Espalda">${DATA.svgBack}</svg><figcaption>Espalda</figcaption></figure></div>`;
  html += mode === 'day'
    ? '<div class="legend"><span><span class="sw" style="background:#f2f2f2"></span>Principal</span><span><span class="sw" style="background:#8a8a8a"></span>Secundario</span><span><span class="sw" style="background:#3c3c3c"></span>No se trabaja</span></div>'
    : '<div class="legend"><span><span class="sw" style="background:#f2f2f2"></span>Más series</span><span><span class="sw" style="background:#5a5a5a"></span>Menos series</span><span><span class="sw" style="background:#3c3c3c"></span>Ninguna</span></div>';
  html += '<div id="mus-info" aria-live="polite"></div>';
  if (mode === 'day') {
    const listed = all.filter((id) => role(id)).sort((a, b) => (role(a) === role(b) ? muscleName(a).localeCompare(muscleName(b)) : role(a) === 'principal' ? -1 : 1));
    html += `<h2>${esc(r.name)}</h2><ul class="list">${listed.map((id) => `<li><button class="item" type="button" data-mus="${id}"><span class="grow"><span class="t">${esc(muscleName(id))}</span></span><span class="s">${role(id) === 'principal' ? 'Principal' : 'Secundario'} · ${num(sets[id] || 0)} series</span></button></li>`).join('')}</ul>`;
  } else {
    const order = mode === 'all' ? all.slice().sort((a, b) => (sets[a] || 0) - (sets[b] || 0)) : all.slice().sort((a, b) => (sets[b] || 0) - (sets[a] || 0));
    html += `<h2>Series por músculo${mode === 'all' ? ' (de menos a más)' : ''}</h2><ul class="list">${order.map((id) => {
      const v = sets[id] || 0, flag = mode === 'all' ? musFlag(v) : null;
      return `<li><button class="item" type="button" data-mus="${id}" style="display:block">
        <span class="mus-row"><span class="t">${esc(muscleName(id))}</span>${flag ? `<span class="badge ${flag.cls}">! ${flag.text}</span>` : ''}<span class="v">${num(v)}</span></span>
        <span class="bar" aria-hidden="true"><i style="width:${(v / max) * 100}%"></i></span></button></li>`;
    }).join('')}</ul>`;
  }
  $('#v-musculos').innerHTML = html;
  document.querySelectorAll('#v-musculos .m').forEach((g) => {
    const id = g.dataset.muscle;
    g.querySelectorAll(':scope > *').forEach((p) => { p.style.fill = fill(id); });
    g.setAttribute('role', 'button'); g.setAttribute('tabindex', '0');
    g.setAttribute('aria-label', `${muscleName(id)}: ${num(sets[id] || 0)} series`);
    g.classList.toggle('sel', S.musSel === id);
  });
  S.musData = data;
  if (S.musSel) showMuscle(S.musSel);
}
function showMuscle(id) {
  S.musSel = id;
  document.querySelectorAll('#v-musculos .m').forEach((g) => g.classList.toggle('sel', g.dataset.muscle === id));
  const { acc, users } = S.musData, list = users[id] || [], v = acc[id] || 0, flag = S.musMode === 'all' ? musFlag(v) : null;
  $('#mus-info').innerHTML = `<div class="info"><h2 class="h-card">${esc(muscleName(id))}</h2>
    <p>${num(v)} series${flag ? ` · <b>${flag.text}</b>` : ''}</p>
    ${list.length ? `<p class="muted">Lo trabajan:</p><ul class="plain">${list.map((u) => `<li><b>${esc(exName(u.ex))}</b><span class="muted"> · ${u.role} · ${esc(u.where)}</span></li>`).join('')}</ul>`
      : '<p class="muted">Ningún ejercicio lo trabaja.</p>'}</div>`;
}
function onMusculosClick(e) {
  const g = e.target.closest('.m'); if (g) return showMuscle(g.dataset.muscle);
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.mode) { S.musMode = b.dataset.mode; S.musSel = null; return render(); }
  if (b.dataset.mday) { S.musDay = b.dataset.mday; S.musSel = null; return render(); }
  if (b.dataset.mus) { showMuscle(b.dataset.mus); $('#mus-info').scrollIntoView({ block: 'nearest' }); }
}

// ================= Ajustes =================
function renderAjustes() {
  const err = S.mock === 'error';
  const statusText = {
    ok: `Última sincronización: hoy ${hhmm(S.syncedAt)}. No hay cambios pendientes.`, pending: 'Hay cambios guardados en este celular que todavía no se subieron.',
    offline: 'Sin conexión. Los cambios pendientes se suben solos cuando vuelva la señal.', empty: 'Tu cuenta todavía no tiene datos. Lo que registres se sube solo.', loading: 'Sincronizando…',
    error: '',
  }[S.mock];
  $('#v-ajustes').innerHTML = `
    <div class="status ${err ? 'err' : ''}" role="status">${err
      ? '<p class="err-t">Tu sesión venció.</p><p class="muted">Volvé a entrar para seguir sincronizando. Los datos de este celular están a salvo.</p>'
      : `<p>${esc(statusText)}</p>`}</div>
    <div class="row-actions" style="margin-bottom:16px">${err
      ? '<button class="btn primary" type="button" id="relogin">Volver a entrar</button>'
      : '<button class="btn primary" type="button" id="sync-now">Sincronizar ahora</button>'}</div>
    <h2>Avisos en Músculos</h2>
    <div class="field"><label for="f-low">Marcar «Poco» con menos de estas series por rotación</label><input id="f-low" inputmode="numeric" value="${S.lowSets}"></div>
    <p class="muted">Un músculo con 0 series siempre se marca «Sin trabajo».</p>
    <h2>Cuenta</h2>
    <p>Entraste como <strong>[tu email]</strong>.</p>
    <p class="muted">Tus datos se guardan en tu cuenta y se sincronizan entre el celular y la computadora.</p>
    <button class="btn wide" type="button" id="logout">Cerrar sesión</button>
    <h2>Datos</h2>
    <button class="btn wide" type="button" id="export">Exportar todo (JSON)</button>`;
}
function onAjustesClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'sync-now') { S.mock = 'ok'; S.syncedAt = new Date(); $('#mock-state').value = 'ok'; toast('Maqueta: acá la app sincronizaría con tu cuenta.'); return render(); }
  if (b.id === 'relogin') return toast('Maqueta: acá la app abriría la pantalla para entrar.');
  if (b.id === 'logout') return toast('Maqueta: acá la app cerraría la sesión.');
  if (b.id === 'export') {
    const blob = new Blob([JSON.stringify({ ejercicios: CAT, rutinas: ROUTINES, sesiones: HIST }, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'gym-helper.json' });
    a.click(); URL.revokeObjectURL(a.href); toast('Archivo descargado: gym-helper.json');
  }
}
function onAjustesChange(e) {
  if (e.target.id !== 'f-low') return;
  const v = parseNum(e.target.value);
  if (!Number.isFinite(v) || v < 1) { e.target.value = S.lowSets; return toast('Poné un número de 1 o más.'); }
  S.lowSets = v; toast(`Guardado: «Poco» con menos de ${num(v)} series.`);
}

// ---------- wiring ----------
$('#v-nueva').addEventListener('click', onNuevaClick);
$('#v-nueva').addEventListener('change', onNuevaChange);
$('#v-nueva').addEventListener('pointerdown', onPlatePointerDown);
$('#v-nueva').addEventListener('pointermove', onPlatePointerMove);
['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => $('#v-nueva').addEventListener(ev, cancelHold));
$('#v-nueva').addEventListener('contextmenu', onPlateContextMenu);
$('#v-registro').addEventListener('click', onRegistroClick);
$('#v-evolucion').addEventListener('click', onEvolucionClick);
$('#v-evolucion').addEventListener('input', (e) => { if (e.target.id === 'evo-q') { S.evoQuery = e.target.value; renderEvoList(); } });
$('#v-rutinas').addEventListener('click', onRutinasClick);
$('#v-rutinas').addEventListener('change', onRutinasChange);
$('#v-musculos').addEventListener('click', onMusculosClick);
$('#v-musculos').addEventListener('keydown', (e) => {
  const g = e.target.closest('.m'); if (!g || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault(); showMuscle(g.dataset.muscle);
});
$('#v-ajustes').addEventListener('click', onAjustesClick);
$('#v-ajustes').addEventListener('change', onAjustesChange);
$('#gear').addEventListener('click', () => { location.hash = '#ajustes'; });
$('#mock-state').addEventListener('change', (e) => { S.mock = e.target.value; render(); });
window.addEventListener('hashchange', () => show(location.hash.slice(1)));
show(location.hash.slice(1) || 'nueva');
