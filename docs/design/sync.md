# Sync

The data on each device is the main copy (IndexedDB). The server copy in Cloudflare D1 is the meeting point and the backup. The app never waits for the network: a set is saved on the device at once, with or without signal.

## Parts
- **One Cloudflare Worker** serves the app files (static assets) and the API under `/api`.
- **Cloudflare D1** (SQLite) holds the data of every user. The tables are in `data.md`.
- **Cloudflare Access** puts a login in front of the whole Worker: app, API and preview versions (one "Enable Cloudflare Access" setting). The login is an email code or Google. Free for up to 50 users.

## Login and the user id
- Access adds a signed token to each request (`Cf-Access-Jwt-Assertion`). The Worker checks its signature and audience on every API call, and takes the user id from it (`sub`). A request with no valid token gets 401 and touches no data.
- Only invited people can log in: the Access policy is an allow-list of emails.
- One data-access module builds every query and always adds `WHERE user_id = ?` with that id; no other request code sends SQL. (The daily backup reads every table, from the cron trigger only: `backup.md`.) A user can never read or write the rows of another user, and a CI test checks it.
- `GET /api/me` returns the user id and email. Ajustes shows the email.
- There is no token for the user to paste, and no device setup.

## When a sync starts
- When the app opens, when it comes back to the screen, and when the signal comes back (`online` event).
- 5 seconds after the last local change.
- Every 5 minutes while the app is on the screen, and every 20 seconds while Nueva sesión is on the screen, so a session marked on another device shows soon (owner's decision, 2026-12-17). Never in the background (this saves battery). A sync with no changes is two small requests and reads only the index.
- With **Sincronizar ahora** in Ajustes.

## The sync loop
1. **Lock.** Only one tab syncs at a time (`navigator.locks`).
2. **Push.** `POST /api/changes` with every record changed on this device since the last sync. For each record, the server keeps the incoming copy only if its `updatedAt` is newer than the stored one, and then gives it the next `rev` of that user.
3. **Pull.** `GET /api/changes?since=<rev>` returns every record of the user with a `rev` above the device's last `rev`, the new last `rev`, and the database's `epoch`. The device keeps each record whose `updatedAt` is newer than its own copy.
4. **Status.** "Sincronizado 19:42", "Cambios sin subir", or the error.

Each API call has a time limit of 30 s (`CALL_TIMEOUT_MS`). A call with no answer by then counts as offline, so a stalled gym network cannot keep "Sincronizando…" and a disabled **Sincronizar ahora** for minutes, nor hold the lock.

- The unit of merge is one record (a session, a routine, an exercise, the draft). For the same record, the newest `updatedAt` wins. If the phone and the PC edit **the same routine** while both are offline, the older edit is lost. For one person this is rare, and the session records never conflict, because each session is written by one device.
- The draft (the session in progress, `data.md`) merges as one record too: if two devices mark sets within the same few seconds, or while offline, the older marks are lost. A draft that the app made by itself never wins over one that a user changed (`data.md`, Draft).
- A save that leaves a record as it was is not stored or pushed, and the record keeps its old `updatedAt`. A new time would let a stale copy win over a newer edit from another device: on 2026-12-15 a phone undid a routine edit this way, with a save that changed nothing.
- Push and pull use one function to compare records, so a second sync with no new changes changes nothing (round-trip test).
- A delete is a record with `deleted: true`. It stays, so the other devices learn about it.

## A restored server
After a restore from a backup, the server is older than the devices: it lacks the records that were sent after the copy was made, and its `rev` is lower. A device that asks for the records above its own `rev` would get nothing, and it would not send again what it had already sent. So the device checks each pull:
- **A new `epoch`**: the server is another copy of the database. Every restore from a backup file makes a new epoch, because the file does not carry it.
- **A `rev` below the device's own**: the same database was put back in time (D1 Time Travel keeps the epoch).

Either way, the pull writes nothing. The device puts all of its records in the outbox, forgets the server's `rev` and `epoch`, pushes, and pulls from 0. The server keeps the newer copy of each record, so the records it lost come back, and the device gets every record of the server. A device with no stored epoch (the first sync, or the first one after this check was added) only stores it.

The rev check alone is not enough: if another device sends records first, the server's `rev` can climb back to this device's value, and the restore goes unseen.

## The API (`src/api.js`)
| Call | Answer |
|---|---|
| `GET /api/me` | `{ userId, email }` from the token |
| `GET /api/changes?since=<rev>` | `{ rev, epoch, changes: { exercises, routines, sessions, settings, drafts } }`: every record of the user above `since` |
| `POST /api/changes` with `{ exercises?, routines?, sessions?, settings?, drafts? }` | `{ written, rev }`: how many records won, and the user's rev after the push |
| `POST /api/errors` with `{ errors: [...] }` | `{ received }`: the error reports of the app, written to Workers Logs (`observability.md`) |

- Errors are `{ error: <code> }`: 401 `not-logged-in`, 503 `not-configured` (no Access settings), 400 for a bad body, id, date or `since`, 403 `bad-origin`, 415 `not-json`, 413 for a body over 1 MB or a record over 100 KB.
- Each record needs `id` (letters, digits, `-` and `_`, at most 100), `updatedAt` (a date, at most 1 day ahead of the server clock) and `deleted` (true or false). The server stores `updatedAt` in one form (`toISOString`).
- A write needs the app's own `Origin` and JSON (`Content-Type: application/json`), so another site cannot write with the user's login cookie.

## Traps
- **Expired login.** When the Access session ends, an API call gets a redirect to the login page, not JSON. Calls use `redirect: 'manual'`; a redirect or a 401 means "Tu sesión venció": Ajustes shows **Volver a entrar**, and the data on the device is safe. **Volver a entrar** loads `/?entrar`, which the service worker sends to the network, so Access can ask for the login.
- **Another account on one device.** The device keeps the account of its data (`owner`, from `GET /api/me`). Each sync checks it first: if another person logged in, the sync stops ("Otra cuenta: no se sincroniza"), so it never uploads the first person's data to the second account.
- **Cerrar sesión** deletes the device copy, then opens the Access logout (`/cdn-cgi/access/logout`). With changes not yet uploaded, the dialog says that they are lost.
- **Offline start.** The service worker serves the cached app files, so the app opens with no signal. It never caches a login page or an `/api` answer as an app file.
- **New versions.** One cache holds one version: all app files, downloaded together when the worker installs, and served cache first. `VERSION` in `sw.js` is a hash of the app files (`npm run stamp-sw`; a repo test checks it), so each change of an app file makes a new worker. The browser looks for a new `sw.js` at each page load, and the app also asks when it comes back on screen. The new worker installs beside the old one and waits. The page switches to it by itself, only at a safe moment: when the app opens and the user has not tapped yet, or when it comes back on screen, and never while a dialog is open, a field has the keyboard or a plate is held (`public/js/updates.js`). The new worker starts only together with the reload, because it deletes the old cache: an old page that kept running would load its later modules (a view, the exercise picker) from the new version. The reload keeps the scroll position, and the session in progress is already saved on the device. Then a notice slides in from the left: "App updated". A tab that still runs an old version closes its device database when a newer version needs to upgrade it, and reloads. If the app has not drawn its first screen after 8 s (a file failed to load), `start-check.js` says so and offers a reload.
- **Versions side by side.** A version can arrive in the middle of a session, and other devices can run an older version for days. So every change keeps these working (`AGENTS.md`, "Updates while in use"):
  - Stored data only grows: a field is never renamed or given a new meaning, and each version reads every shape that an older one saved (the session in progress too).
  - An older version keeps the fields that a newer one saved, so its edits do not remove them (`test/e2e/newer-fields.spec.js`).
  - The API only grows: the Worker updates for every device at once, so it accepts the requests of older apps, and a migration drops a column or a table only when no older app can still use it.
  - A change to stored data goes in three steps: code that reads both shapes, then the data change (it covers the session in progress too), and only in a later version the end of the old shape.
- **Device clocks.** `updatedAt` comes from the device clock. A phone clock that is very wrong can make an old edit win. The server rejects an `updatedAt` more than 1 day in the future.
- **Free limits.** D1 free: 5 million rows read and 100,000 rows written per day, 500 MB per database. Since 2026-09-01, queries fail after the daily limit. A sync with no changes reads only the index on `(user_id, rev)`, so one user stays far below the limits.

## Tests
- Logic: the merge rule (newest wins, delete stays deleted, equal times keep the stored copy).
- Worker in the Workers runtime with a local D1 and the real migrations: no valid token gives 401; user A cannot read user B; push then pull returns the same records; a second sync changes nothing.
- End to end: two browsers (phone and PC), edits on both while offline, then sync. The screen tests run `wrangler dev` with a local stand-in for the Access team (`test/e2e/access-server.js`), so the Worker checks real signed tokens with its own verifier.
