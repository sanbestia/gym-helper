# Gym helper: design (draft, 2026-12-11)

A small offline web app (PWA) that replaces the owner's routine sheet (an xlsx file). It works on a mid-range Android phone and on the PC, with shared data.

| File | Subject |
|---|---|
| `screens.md` | The tabs and what each one shows |
| `mockup/` | Clickable mockup of the 5 tabs and Ajustes. Open `mockup/index.html` through a local web server (`python3 -m http.server` in that folder). Visual rules: `/DESIGN.md`. It reads the owner's private plan and history from `mockup/data.local.js` and `mockup/history.local.js`, which a private builder writes and git ignores. Without them it opens empty |
| `exercise-map.local.md` | Private, not in git: which sheet name feeds which exercise |
| `data.md` | The data files, the records, the rotation and the progression rule |
| `sync.md` | How the phone and the PC stay in step through one Cloudflare Worker and D1 |
| `import.md` | The one-time import of the sessions from the xlsx |
| `stack.md` | Technology, size budget, repo, tests and CI/CD |
| `deploy.md` | The deploy workflow and the owner's one-time setup of Cloudflare and GitHub |
| `backup.md` | The daily copy of the database to R2, its setup, and how to restore it |
| `observability.md` | What the Worker logs, the error reports of the app, and the daily backup check |
| `build-order.md` | The order of the work: one pull request for each step, with its tests |

## Decisions made by the user
- Storage: **Cloudflare D1** behind one Cloudflare Worker that also serves the app, with **Cloudflare Access** for the login. `user_id` in every table, so other people can use the app later (2026-12-12; this replaces the private GitHub data repo of 2026-12-11).
- The code repo is **public** from the start (2026-12-12). Nothing secret or personal goes into git: `docs/research/security/public-repo.md`.
- Scale: **invited people only** (Cloudflare Access email allow-list). A larger version would be a new private repo with the changes in `docs/research/security/` (2026-12-12).
- Login: **Sign in with Google**, with an emailed code as the backup, for an allow-list of exact emails; the session lasts 1 month. No login code in the app. Opening the app to any Google account is a one-rule change in Access, but it needs the larger version's changes first: the user limit, abuse limits, the law and public pages (2026-12-14; setup in `deploy.md`, step 8).
- Backup: **once a day, the whole database** is copied into a private Cloudflare R2 bucket by the Worker's cron trigger, and each copy is kept **90 days**. The backup never uses **10% of the R2 free tier**, by limits in the code and tests. After a restore, the devices send back what the copy lacks (2026-12-14; `backup.md`).
- Simple app with tabs, close to the sheet. openGym was rejected as "too crowded".
- Tabs: **Nueva sesión · Registro · Evolución · Rutinas · Volumen**, and Ajustes as a gear icon at the top right. The fifth tab was called Músculos until 2026-12-15; the owner renamed it Volumen (English: Volume), the training term for the sets each muscle gets. "Carga" was rejected because in Spanish training texts it means the weight lifted. The route and the code keep the name `musculos`.
- Phone: **Android, mid-range** ("not high end"): the app must not use many resources.
- No rest timer for now.
- Rules from the sheet that the app keeps: dumbbell weight is the total of both dumbbells; with a moving pulley, the logged weight is the stack weight / 2; fixed reps per set; no supersets.

- Rutinas is the editing tab: routines can be created, renamed, deleted and reordered; exercises come from one catalog with search and "Crear ejercicio"; any number of sets (2026-12-11).
- A session is a copy of its routine; at the end, a dialog offers to save the shape changes in the routine (2026-12-11).
- The finish dialog also offers reps changes (2026-12-17).
- Finishing a session always asks first, also with every set done (2026-12-17).
- The session in progress syncs between devices, and Nueva sesión syncs every 20 seconds while it is on screen (2026-12-17).
- An exercise done on one side at a time has an "each side" setting: the reps or seconds of a set are for one side, and one tap marks the set after both sides. It counts as one set in Volumen and in the progress bar. Nueva sesión shows a tag next to the name and a line on each plate. The one-sided built-ins have it on; the user can change it for any exercise, like the step (2026-12-17).
- Cardio is a list of sets with speed and time, optional warm-up and cool-down, and a rest (speed and time) between sets (2026-12-11).
- Past sessions keep the routine name of their day (2026-12-11).
- The body map of Volumen uses the drawing of the owner's own muscle map page. Its origin is unknown, and the owner chose to use it freely (2026-12-12).
- Coverage rule: every muscle is in 1 focused exercise or in 3 related exercises over the rotation. The app logic gets a function for it, tested with sample plans; the owner's own plan is checked in a private note (2026-12-12).
- The owner's training plan is **private**: it is never in git. The exercise list is not private, but it goes into the repo only after it is expanded (2026-12-12).
- Volumen flags muscles with 0 sets ("Sin trabajo") and fewer than 6 sets per rotation ("Poco"); the limit is editable (2026-12-11).
- **Built-in exercises** (2026-12-15): the app comes with a catalog of exercises whose name, kind and muscles are fixed, in English and Spanish. The user changes only the step and how the weight is logged. Only the exercises that a user makes can be fully edited. The owner's exercises that match a built-in became built-ins (the owner named the unclear ones); the others stay the owner's own.
- **Automatic updates** (2026-12-18): a new version starts by itself at a safe moment (the app opens, or comes back on screen, with nothing being edited), and a notice slides in from the left. The owner's rule: every change must keep working for a user who gets the update while using the app, and for devices that still run an older version (`AGENTS.md`).
- Times as minutes and seconds (2026-12-18): a timed set shows as `M:SS` everywhere (plates, Registro, Evolución), and the edit dialog has a minutes box and a seconds box. The data keeps seconds. The punching bag is a timed built-in with 3-minute rounds.
- More built-ins from the owner's own exercises (2026-12-18): oblique crunch, sit-up, butterfly sit-up, lying bent-knee leg hold, side plank hip dip and punching bag became built-ins with their old ids, so their history stays. Three own exercises merged into a built-in in the data (floor crunch, floor sit-up, a machine crunch whose logged weights were halved). Stretching stays the owner's own.
- **Exercise sheet** (2026-12-15): tapping an exercise name opens one sheet with how to do the exercise (steps in text; pictures may come later), a small body map and its main and secondary muscles. The sheet has no weights: weights change only in Nueva sesión and the routine editor. There is no Exercises tab, because the owner found it worth less than Volumen: Rutinas has a Rutinas | Ejercicios switch, and the Ejercicios view has the search, the sheet of each exercise and Create.
- Body-weight and timed exercises are done with body weight plus an optional extra weight, so their sets can carry extra kg (2026-12-12).
- Nueva sesión has a progress bar for the whole session, always in view by default; Ajustes can let it scroll away or hide it (owner's idea of 2026-12-12, built 2026-12-14).
- The app has a language choice in Ajustes: English (US), the default, and Spanish (Argentina, vos). The choice is a synced setting (2026-12-14).

## Prior art
`docs/research/prior-art/` (the apps, the sync code and the libraries this design builds on). UI patterns for round 3: `docs/research/ui-patterns/`.
