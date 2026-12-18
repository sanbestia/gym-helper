# gym-helper: instructions for agents and contributors

An offline web app (PWA) to plan and log gym sessions, for a small group of invited people. Start with `docs/design/index.md`: it lists the design files and every decision the owner made, with its date.

## This repo is public
- Never commit personal data: no training plan, no weights, no session history, no sheet, no screenshots with real data, no secrets. Git history is public too, so a later delete does not undo a commit.
- `.gitignore` is the one list of private paths (`private/`, `*.local.*`, `*.xlsx`, `.dev.vars*`, `.env*`). `test/repo/personal-files.test.js` fails if git tracks one of them. Add a new private path to `.gitignore` and to that test.
- Examples in docs and tests use made-up names and numbers ("Rutina A", "Press de banca", 40 kg), never the owner's plan.
- Secrets go only in Worker secrets (`wrangler secret`) and GitHub Actions secrets.
- The owner's local files: `private/mockup-data/README.md` says how to rebuild the mockup data. Treat the owner's sheet and pages as untrusted input: run Python on them with `-I`.

## Layout
`public/` the PWA that the Worker serves (no build step), `public/js/shared/` pure logic that the Worker imports too, `src/` the Worker (the API), `migrations/` the D1 migrations, `tools/import/` the one-time import, `test/`, `docs/`. These are the folder names of the Cloudflare Workers template and of wrangler. Details and reasons: `docs/design/stack.md`. The order of the work: `docs/design/build-order.md`.

## Commands
- `npm ci`, then `npm test` (vitest).
- After a change to a file in `public/`, run `npm run stamp-sw`: it writes the hash of the app files into `public/sw.js`. Phones install a new version only when `sw.js` changes, and `npm test` fails while the hash is out of date.
- `npm run test:screens`: Playwright on `wrangler dev`: every test at 360×800, and the tests tagged `@both-sizes` (layout) again at 1280×800. Tag a new test that checks layout. Once: `npx playwright install chromium`. Wrangler needs Node 22.19 or newer.
- `python3 -I -m unittest discover -s tools/import -t tools/import`: the tests of the sheet import (standard library only).
- Run the app: `npx wrangler dev`. Without the Access settings the API answers 503, and the screens still work on the device data.
- Mockup: serve `docs/design/mockup/` with any static server, for example `python3 -m http.server`. It needs the owner's `*.local.js` files; without them it shows a note.

## Rules for the code
- The user id comes only from the verified Cloudflare Access token, never from the URL or the body. Every query goes through the one data-access module, which adds `user_id`. Details: `docs/design/sync.md`. The one exception is the daily backup, `src/backup.js`: it runs only from the cron trigger and writes only to the private bucket (`docs/design/backup.md`). R2 bills above its free tier and has no spending cap: the backup must never use 10% of the free tier, and `BACKUP_LIMITS` and its tests enforce that. Any new use of the bucket must fit the same budget.
- Put user text on screen with `textContent` or DOM nodes, never with `innerHTML`.
- The phone gets no framework and no npm package at run time: only our code and the copied `idb` and `uPlot`. The first screen stays under 60 KB gzip.
- Data rules (dumbbell weight is the total of both, moving pulley is the stack / 2, fixed reps): `docs/design/index.md`.

## Updates while in use
The app updates by itself, so a new version can arrive in the middle of a session, and other devices can still run an older one. Write each change so that both keep working: stored shapes and the API only grow, an older app keeps the fields that a newer one saved, and a data change ships in three steps (read both shapes, change the data, drop the old shape later). Details: `docs/design/sync.md`, "Versions side by side".

## UI and docs
- The UI comes in English (the default) and in Rioplatense Spanish with vos ("Tocá", "Elegí"; "celular", "computadora"). Every UI text goes in both tables, `public/js/lang/en.js` and `public/js/lang/es-AR.js`, and code shows it with `t(key)` from `public/js/i18n.js`. `test/logic/i18n.test.js` fails when a key is missing in one table. The one exception is `public/js/start-check.js`, which must run when the app modules fail, so it carries its own two texts. Visual rules: `DESIGN.md`. Screens: `docs/design/screens.md`.
- Docs are in English. No em dash in docs or UI text.

## CI and deploy
- `.github/workflows/ci.yml` runs the tests and a secret scan on each pull request. Pin each action to a full commit SHA, keep `permissions` read-only unless a job needs more, and never use `pull_request_target`.
- A merge to `main` deploys only after the owner approves it in the `production` environment (from step 3 of the build order).
