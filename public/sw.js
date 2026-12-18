// Offline start and updates (docs/design/sync.md, "Offline start" and "New versions").
// One cache holds one version of the app: every app file, downloaded together at install.
// The page gets only files of that version (cache first), so a version never mixes with
// the next one. A new version installs beside the old one and waits; the app offers the
// switch, and the page reloads only when the user taps it.
// VERSION is a hash of the app files: `npm run stamp-sw` writes it, and a repo test fails
// when it is out of date, so every change of an app file makes a new version.
const VERSION = '8bdfa0c12373';
const CACHE = `app-${VERSION}`;
const APP_FILES = [
  '/', '/manifest.webmanifest', '/icon.svg', '/css/app.css', '/css/uplot.css',
  '/js/app.js', '/js/body-map.js', '/js/catalog.js', '/js/chart.js', '/js/db.js', '/js/dom.js', '/js/error-report.js', '/js/evolution.js', '/js/exercise-info.js', '/js/exercise-picker.js', '/js/format.js', '/js/how-to/en.js', '/js/how-to/es-AR.js', '/js/i18n.js', '/js/lang/en.js', '/js/lang/es-AR.js', '/js/muscle-shades.js', '/js/numbers-dialog.js', '/js/session.js', '/js/sortable.js', '/js/start-check.js', '/js/sync.js', '/js/updates.js', '/js/views/ajustes.js', '/js/views/evolucion.js', '/js/views/rutinas.js', '/js/views/musculos.js', '/js/views/nueva.js', '/js/views/registro.js', '/js/vendor/idb.js', '/js/vendor/uplot.js',
  '/js/shared/coverage.js', '/js/shared/merge.js', '/js/shared/muscles.js', '/js/shared/progression.js', '/js/shared/rotation.js', '/js/shared/routine-changes.js',
];

// Never cache a redirect (the Access login page), an error or another site's answer.
const cacheable = (response) => response.ok && response.type === 'basic' && !response.redirected;

// All files or none: one bad answer fails the install, and the browser tries again later.
async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(APP_FILES.map(async (path) => {
    const response = await fetch(path, { cache: 'no-cache' });
    if (!cacheable(response)) throw new Error(`${path}: ${response.status}`);
    await cache.put(path, response);
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// The app sends this when the user taps the update button.
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

// Not from the cache: the API, the Access pages (/cdn-cgi/: login, logout), and the page load
// of "Volver a entrar" (/?entrar), which must reach Access so it can ask for the login again.
const servedFromCache = (url, request) =>
  !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/cdn-cgi/') &&
  !(request.mode === 'navigate' && url.searchParams.has('entrar'));

// Every page load gets the cached "/": the asset server redirects /index.html to /, and a
// browser refuses a redirected answer for a page load.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || !servedFromCache(url, event.request)) return;
  const key = event.request.mode === 'navigate' ? '/' : url.pathname;
  event.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(key)) ?? fetch(event.request)));
});
