// Offline start (docs/design/sync.md, "Offline start"): serve the app files from the cache, and
// update the cache in the background (stale-while-revalidate). Never cache /api, a redirect
// (the Access login) or an error. Every page load gets the cached "/": the asset server
// redirects /index.html to /, and a browser refuses a redirected answer for a page load.
const CACHE = 'app-v8';
const APP_FILES = [
  '/', '/manifest.webmanifest', '/icon.svg', '/css/app.css', '/css/uplot.css',
  '/js/app.js', '/js/body-map.js', '/js/chart.js', '/js/db.js', '/js/dom.js', '/js/evolution.js', '/js/exercise-picker.js', '/js/format.js', '/js/i18n.js', '/js/lang/en.js', '/js/lang/es-AR.js', '/js/numbers-dialog.js', '/js/session.js', '/js/sortable.js', '/js/sync.js', '/js/views/ajustes.js', '/js/views/evolucion.js', '/js/views/rutinas.js', '/js/views/musculos.js', '/js/views/nueva.js', '/js/views/registro.js', '/js/vendor/idb.js', '/js/vendor/uplot.js',
  '/js/shared/coverage.js', '/js/shared/merge.js', '/js/shared/muscles.js', '/js/shared/progression.js', '/js/shared/rotation.js', '/js/shared/routine-changes.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// Not from the cache: the API, the Access pages (/cdn-cgi/: login, logout), and the page load
// of "Volver a entrar" (/?entrar), which must reach Access so it can ask for the login again.
const servedFromCache = (url, request) =>
  !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/cdn-cgi/') &&
  !(request.mode === 'navigate' && url.searchParams.has('entrar'));

const cacheable = (response) => response.ok && response.type === 'basic' && !response.redirected;

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || !servedFromCache(url, event.request)) return;
  const key = event.request.mode === 'navigate' ? '/' : url.pathname;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(key);
      const fresh = fetch(event.request).then((response) => {
        if (cacheable(response)) cache.put(key, response.clone());
        return response;
      });
      if (cached) {
        event.waitUntil(fresh.catch(() => {}));
        return cached;
      }
      return fresh;
    }),
  );
});
