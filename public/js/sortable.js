// Drag to reorder (docs/design/screens.md, Rutinas; owner's decision 2026-12-11). Only the
// handle starts a drag, so a finger can still scroll the list. Arrow Up and Down on a focused
// handle move the row too.
// A list is `<ul data-sort>` with `<li class="sort-row" data-sort-id>` rows, each with a `.handle`.
import { $ } from './dom.js';

const COLLAPSE_MS = 200;      // the rows collapse to their names, and expand again on drop
const DRAG_READY_MS = 300;    // moves before this do not count, so nothing moves by mistake
const CATCH_UP_MS = 100;      // the held row glides to the finger
const EDGE_PX = 48;           // near an edge, the page scrolls
const AUTOSCROLL_MAX_PX = 12; // the most the page scrolls in one frame

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const easeOut = (p) => 1 - (1 - p) ** 3;
const sortRows = (list) => [...list.querySelectorAll(':scope > .sort-row')];
const rowHeights = (rows) => new Map(rows.map((r) => [r.dataset.sortId, r.offsetHeight]));
const naturalCenter = (row, listTop) => listTop + row.offsetTop + row.offsetHeight / 2;   // without its transform

// `onMove(list, order, movedId)` gets the new order of sort ids; it saves and redraws.
// `onCancel()` redraws after a drag that changed nothing.
export function makeSortable(root, { onMove, onCancel }) {
  let drag = null;

  function animateHeights(rows, from, ms) {
    if (!ms) return;
    for (const r of rows) {
      const before = from.get(r.dataset.sortId), after = r.offsetHeight;
      if (before != null && before !== after) r.animate([{ height: `${before}px` }, { height: `${after}px` }], { duration: ms, easing: 'cubic-bezier(.2,.7,.3,1)' });
    }
  }

  function onDown(e) {
    const handle = e.target.closest('.handle');
    if (!handle || e.button !== 0 || drag) return;
    e.preventDefault();
    const row = handle.closest('.sort-row'), list = row.parentElement, rows = sortRows(list);
    handle.setPointerCapture(e.pointerId);
    const before = rowHeights(rows), centerBefore = row.getBoundingClientRect().top + row.offsetHeight / 2;
    $('#main').style.minHeight = `${$('#main').offsetHeight}px`;   // keeps the scroll range while the rows are short
    document.documentElement.classList.add('sorting-page');
    list.classList.add('sorting');
    row.classList.add('dragging');
    const ms = reducedMotion() ? 0 : COLLAPSE_MS;
    animateHeights(rows, before, ms);
    drag = {
      list, row, rows, pointerId: e.pointerId, from: rows.indexOf(row), to: rows.indexOf(row), start: performance.now(),
      collapseMs: ms, anchorY: e.clientY, offset0: centerBefore - e.clientY, pointerY: e.clientY, readyAt: null, readyOffset: 0,
      gap: parseFloat(getComputedStyle(list).rowGap) || 0, frame: 0,
    };
    drag.frame = requestAnimationFrame(frame);
  }

  function frame(now) {
    if (!drag) return;
    const d = drag;
    if (now - d.start < DRAG_READY_MS) holdUnderFinger(d, now - d.start);
    else {
      if (d.readyAt == null) { d.readyAt = now; d.readyOffset = d.pointerY - d.anchorY; }
      const p = d.collapseMs ? Math.min(1, (now - d.readyAt) / CATCH_UP_MS) : 1;
      autoScroll(d);
      placeRows(d, d.pointerY - d.readyOffset * (1 - easeOut(p)));
    }
    d.frame = requestAnimationFrame(frame);
  }

  // While the rows collapse, the held row glides from where it was to the finger, and the page scrolls to keep it there.
  function holdUnderFinger(d, elapsed) {
    const p = d.collapseMs ? Math.min(1, elapsed / d.collapseMs) : 1;
    const target = d.anchorY + d.offset0 * (1 - easeOut(p));
    window.scrollBy(0, naturalCenter(d.row, d.list.getBoundingClientRect().top) - target);
    d.row.style.transform = `translateY(${target - naturalCenter(d.row, d.list.getBoundingClientRect().top)}px)`;
  }

  // The held row goes to `wanted` (the finger), inside the list. The rows it passes slide by its height.
  function placeRows(d, wanted) {
    const box = d.list.getBoundingClientRect(), height = d.row.offsetHeight;
    const center = Math.min(box.bottom - height / 2, Math.max(box.top + height / 2, wanted));
    d.row.style.transform = `translateY(${center - naturalCenter(d.row, box.top)}px)`;
    d.to = d.rows.filter((r) => r !== d.row && naturalCenter(r, box.top) < center).length;
    d.rows.forEach((r, i) => {
      if (r === d.row) return;
      const shift = d.from < i && i <= d.to ? -(height + d.gap) : d.to <= i && i < d.from ? height + d.gap : 0;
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

  function onPointerMove(e) { if (drag && e.pointerId === drag.pointerId) drag.pointerY = e.clientY; }

  function end(e, cancelled) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    drag = null;
    cancelAnimationFrame(d.frame);
    const id = d.row.dataset.sortId, collapsed = rowHeights(d.rows), keepTop = d.row.getBoundingClientRect().top;
    document.documentElement.classList.remove('sorting-page');
    const order = d.rows.map((r) => r.dataset.sortId);
    if (!cancelled && d.readyAt != null && d.to !== d.from) {
      order.splice(d.to, 0, order.splice(d.from, 1)[0]);
      onMove(d.list, order, id);
    } else onCancel();
    expandAround(id, keepTop, collapsed);
  }

  // After the drop the rows grow back, and the page scrolls so the moved row stays where it was dropped.
  function expandAround(id, keepTop, from) {
    const row = root.querySelector(`.sort-row[data-sort-id="${CSS.escape(id)}"]`);
    const done = () => { $('#main').style.minHeight = ''; row?.parentElement.classList.remove('expanding'); };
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

  function onKey(e) {
    const handle = e.target.closest('.handle');
    if (!handle || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const row = handle.closest('.sort-row'), list = row.parentElement;
    const order = sortRows(list).map((r) => r.dataset.sortId);
    const i = order.indexOf(row.dataset.sortId), j = e.key === 'ArrowUp' ? i - 1 : i + 1;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    onMove(list, order, row.dataset.sortId);
  }

  root.addEventListener('pointerdown', onDown);
  root.addEventListener('pointermove', onPointerMove);
  root.addEventListener('pointerup', (e) => end(e, false));
  root.addEventListener('pointercancel', (e) => end(e, true));
  root.addEventListener('keydown', onKey);
}

// The handle of a row: six dots, and a name that says how to move the row without a pointer.
export function dragHandle(label) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const cy of [6, 12, 18]) {
    for (const cx of [9, 15]) {
      const dot = document.createElementNS(SVG_NS, 'circle');
      for (const [k, v] of Object.entries({ cx, cy, r: 1.6 })) dot.setAttribute(k, String(v));
      svg.append(dot);
    }
  }
  const button = document.createElement('button');
  button.className = 'handle';
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.append(svg);
  return button;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
