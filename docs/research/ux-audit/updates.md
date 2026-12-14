# New versions: what the user sees after a deploy

Read from `public/sw.js` and `public/js/app.js`, and from the deploys of 2026-12-14.

## How it works today

- The service worker answers every app file from its cache at once, and fetches a fresh copy in the background (stale-while-revalidate). The fresh copy goes into the cache for the next opening.
- So after a deploy, the **first** opening still shows the old version, and the **second** opening shows the new one. Nothing tells the user that a new version exists.
- When `sw.js` itself changes (a new `CACHE` name, such as `app-v7` to `app-v8`), the new worker installs every file at once, takes control (`skipWaiting`, `clients.claim`), and deletes the old cache.

## Findings

### U1. No sign of a new version (medium)

After a deploy the user runs the old version for one more opening, with no way to know. For a fix of a bug that the user reported, this looks like "the fix did not work". The owner asked about this on 2026-12-14.

Fix (medium): when a fresh file differs from the cached one, or when a new service worker is waiting, show a small bar: "Hay una versión nueva · Actualizar". The button reloads the page. Do not reload by itself: a reload in the middle of a set would lose the scroll place and any open dialog (the draft is safe in IndexedDB).

### U2. The cache can mix files of two versions (medium, inferred)

Each file is refreshed alone, and only when the page asks for it. Two ways give a mix:
- The line drops in the middle of the background refresh: some files are new, some old.
- A lazy file (`body-map.js`, `vendor/uplot.js`) is refreshed only when its screen opens, so it can stay one or more versions behind the rest.

A new `app.js` with an old screen module can fail at import time (a missing export). Then the module graph does not run, and the app stays on "Cargando tu rutina…" with no message (see U3). This was not reproduced; it follows from the code. Today the lazy files change rarely, which lowers the risk.

Fix (medium): treat the app files as one set. A deploy step writes the commit SHA into `sw.js` (for example in the `CACHE` name), so each deploy installs a new worker that downloads all the files together and switches only when all of them are in. Then the page serves only from the cache of one version (cache-first), and U1's bar appears when the new worker is waiting. This is the standard service-worker update flow (the "waiting" worker), and it removes U2 and gives U1 its signal.

### U3. If the app code fails to start, the screen says "Cargando tu rutina…" forever (medium)

The HTML shows "Cargando tu rutina…" until `app.js` draws. If a module fails to load or throws at the top level (U2, a bad deploy, a browser without a needed feature), nothing replaces that text. Storage errors are handled (`storageFailed`), module errors are not.

Fix (small): a second small script file (the CSP allows only files from the site, no inline script) waits about 8 s; if the app did not start, it replaces the text with "La app no arrancó. Cerrala y abrila de nuevo. Si sigue igual, avisá." and a "Recargar" button.

### U4. A lazy load that fails is never tried again (low)

`musculos.js` keeps the promise of `import('../body-map.js')` in a variable. If that import fails once (offline with an evicted cache, or U2), the rejected promise stays, and the body map never shows until the app restarts; there is no message. `chart.js` has the same gap for uPlot: an empty chart box and no message.

Fix (small): on failure, forget the promise, and show "No se pudo cargar el dibujo. Tocá para reintentar." in the box.
