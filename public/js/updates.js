// New versions (docs/design/sync.md, "New versions"). A new version installs in the background
// and waits. The page switches to it by itself, but only at a safe moment: when the app opens
// (before the first tap) or comes back on screen, with no dialog open, no field being typed in
// and no plate being held.
// A reload in the middle of a set would lose that work; at these moments the only state in
// memory is the scroll position, which the reload keeps. Then a notice says that the app updated.
import { h, svg } from './dom.js';
import { t } from './i18n.js';

const RELOADED_FOR_UPDATE = 'gym-helper:updated';   // sessionStorage: the scroll position before the reload
const NOTICE_MS = 3200;
const SLIDE_MS = 280;   // the transition time of .notice in app.css

// The new worker starts only together with the reload: the old page loads some modules later
// (a view, the exercise picker), and after the switch it would get them from the new version.
export function keepUpToDate(registration) {
  if (!registration) return;   // a test browser that blocks service workers gives none
  let switching = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (switching) reloadKeepingPlace(); });
  const switchIfSafe = () => {
    const waiting = registration.waiting;
    if (!waiting || !navigator.serviceWorker.controller || switching || !safeMoment()) return;
    switching = true;
    waiting.postMessage('skip-waiting');
  };
  let touched = false;   // since the page opened
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { touched = true; }, { once: true, capture: true });
  registration.addEventListener('updatefound', () => {
    const installing = registration.installing;
    installing?.addEventListener('statechange', () => { if (installing.state === 'installed' && !touched) switchIfSafe(); });
  });
  switchIfSafe();   // a version that installed during an earlier visit
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    switchIfSafe();
    registration.update().catch(() => {});   // a version found now waits for the next safe moment
  });
}

function safeMoment() {
  return document.visibilityState === 'visible'
    && !document.querySelector('dialog[open]')
    && !document.activeElement?.matches('input, textarea, select')
    && !document.querySelector('.plate.holding');
}

function reloadKeepingPlace() {
  try { sessionStorage.setItem(RELOADED_FOR_UPDATE, JSON.stringify({ scrollY: window.scrollY })); } catch { /* the notice is only a courtesy */ }
  location.reload();
}

// After the first screen: back to the old scroll position, and the notice, once.
export function announceUpdate() {
  let place = null;
  try {
    place = JSON.parse(sessionStorage.getItem(RELOADED_FOR_UPDATE));
    sessionStorage.removeItem(RELOADED_FOR_UPDATE);
  } catch { return; }
  if (!place) return;
  window.scrollTo(0, place.scrollY ?? 0);
  showNotice();
}

// Slides in from the left edge, stays NOTICE_MS, and slides out. Reduced motion: no slide (app.css).
function showNotice() {
  const icon = svg('svg', { class: 'notice-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    svg('path', { d: 'M20 12a8 8 0 1 1-2.34-5.66' }), svg('path', { d: 'M20 4v5h-5' }));
  const notice = h('div', { class: 'notice', role: 'status' }, icon,
    h('span', { class: 'notice-text' }, h('b', {}, t('shell.updated')), h('span', {}, t('shell.updatedDetail'))));
  document.body.append(notice);
  requestAnimationFrame(() => requestAnimationFrame(() => notice.classList.add('in')));
  setTimeout(() => {
    notice.classList.remove('in');
    setTimeout(() => notice.remove(), SLIDE_MS);
  }, NOTICE_MS);
}
