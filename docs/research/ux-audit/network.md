# Slow, failing and missing network

Method as in `performance.md`. The API was delayed, held open, or answered with an error by Playwright's request routing (`page.route('**/api/**')`).

## What works well

- **The workout never waits for the network.** With the API held open for 2 minutes, the app opened from the device and a tap on a set took 59 ms. Every edit goes to IndexedDB first; the sync runs behind it.
- **Offline:** the app opened in 94 ms with the network off, marks worked, Evolución showed every exercise, and the sync went from "Sin conexión" to "Sincronizado" by itself when the network came back (the `online` event).
- **Errors are named in words.** A 500 shows "No se pudo sincronizar". An expired login (401 or a redirect to Access) shows "Tu sesión venció", and Ajustes says the data is safe and offers "Volver a entrar".
- **An expired login never blocks the app.** The service worker serves `/` from the cache, so the owner can log a session even when the Access login (1 month) runs out at the gym.
- **Random faults lose no data.** With every API call delayed 0 to 3 s and 30% of them answered with a 500 (seeded random), the owner marked 3 sets, finished the session and pressed the sync button 6 times. Then the faults stopped and one more sync ran. The outbox was empty, and a new device pulled all 246 sessions, 5 routines and 63 exercises. While a sync runs, the sync button in Ajustes is disabled, so a second tap does nothing.

## Findings

### N1. A new device says "Todavía no tenés rutinas" while it downloads them (high)

On a new device (or after "Cerrar sesión", or after the browser clears its storage), the first pull brings every record. Until it ends, Nueva sesión shows the empty state of a person with no data: "Todavía no tenés rutinas. Llegan con la importación de tu planilla, o creálas en Rutinas." with a link "Ir a Rutinas". The status line says only "Sincronizando…".

- Measured: 2.2 s on the emulated slow phone with the local server. With the API delayed 8 s, the false text stayed on screen the whole time. On a bad gym line the pull can take up to the 30 s limit, and if it fails, the false text stays.
- Risk: the person believes the data is lost, or follows the link and makes the routines again, which gives duplicates after the pull.
- Fix (small): the device knows that it never pulled (no `rev` in `meta`). While that is true and a sync runs, show "Bajando tus datos…" in place of the empty state. If the first pull fails, say "No se pudieron bajar tus datos. Revisá la conexión y tocá Reintentar", with a button that runs the sync. Show the empty state only after a successful first pull that found nothing.

### N2. A hanging line shows "Sincronizando…" for 30 s, then "Sin conexión" (low)

When the server does not answer, the status line says "Sincronizando…" for the full 30 s time limit, then "Sin conexión". With a phone that has signal but a slow server, "Sin conexión" is not exactly true, but the advice that follows it (everything stays on the device) is right. No change needed now; if it confuses, the text can say "Sin conexión con el servidor".

### N3. A redraw after a pull replaces the screen under the user's finger (low, inferred)

When a pull writes records (a change made on another device), `App.reload()` draws the current screen again with new DOM nodes. A dialog that is open is protected (the redraw waits). But a field outside a dialog loses its focus, and the phone keyboard closes: for example the Evolución search, or a number in Ajustes, while the user types. The scroll position stays. This comes from the code (`reload()` → `show()` → `fill()`); it was not reproduced. With one person and one device in use at a time, a pull with changes during typing is rare. Fix only if it is seen: skip the redraw while an input has focus, and run it on blur.

### N4. The browser logs a console error for each file when offline (no action)

With the network off, the service worker still tries to refresh each app file in the background, and Chrome logs "Failed to load resource: net::ERR_INTERNET_DISCONNECTED". The service worker catches the error; the user sees nothing. No change.
