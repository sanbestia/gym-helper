# Prior art: complete open-source gym tracker apps

Rating: ★★★ = could be the base of our app, ★★ = parts to copy, ★ = context only.
Stars and dates are from the GitHub API on 2026-12-11.

## DuarteSantos8/openGym ★★★ (nearest full match; size is the risk)
https://github.com/DuarteSantos8/openGym (26258 stars, AGPL-3.0, last push 2026-12-11, releases every 1-2 weeks)
Stack: React 19 + Vite + Zustand front end; plain `node:http` API that stores JSON files in `./data`; Docker; Capacitor phone apps.

Features that match our design (from the README):
- **Rotation mode** (A, B, C, A...): the next session is the next one not done, whatever the weekday.
- Weights pre-filled from last time; rest timer between sets; PR detection.
- **Progression rules**: linear, double progression, triple progression, adding time; deload on stalls. Pure functions in `frontend/src/lib/progression.js` (65 KB) with tests.
- Pyramid sets with their own reps and rest per set (our "first set heavier" weights).
- Timed exercises (planks), cardio by time and speed, bodyweight exercises (no load).
- **Muscle map** in three modes: volume, recovery, untrained. Each session on the Plan page has a small body map. Data: `frontend/src/lib/muscles.js`, `exercise-muscle-map.json`.
- Machine weight stacks with odd steps; plate math; edit past workouts; log a workout done on paper.
- Import from FitNotes, Strong, Hevy CSV; JSON export; CSV export.
- Offline banner; nothing unsynced is dropped.

**Sync (same design as ours)** (`docs/ARCHITECTURE.md`, section Sync):
- One JSON document per profile with a server revision. A device PUTs with the revision it last saw; if another device wrote in between, the server answers 409 with the current document; the device merges field by field (`frontend/src/lib/sync-merge.js`, 70 KB) and retries.
- Every change carries its own timestamp down to one field, so the newest edit of each field wins and deletes stay deleted.
- State is saved to `localStorage` (and mirrored to a file on the phone apps, because WebView storage can be evicted).
- The GitHub version of this: revision = file sha; on 409 GitHub does not return the document, so the client GETs it, merges and PUTs again. One extra call.

Fit problems for this user:
- **Needs a running server** for sync (Node + Docker + HTTPS for passkeys). The `cloudflare/worker.js` is only a static failover for the project's own website, not a free API host. Options: the user's PC (must be on), an Oracle free VM, or a fork with a GitHub storage adapter.
- **Size on a low-end phone**: the demo (`https://opengym.ch/demo/`) preloads 72 JS files, about 3956 KB raw / 1148 KB gzip, measured 2026-12-11. `exercises-*.js` alone is 1244 KB raw (5,632 exercises). The Android APK is about 315 MB (exercise animations). Compare: our planned app target is under 150 KB.
- Scope: huge (watch apps, AI coach, 26 languages, health sync). A fork means following a very active upstream or freezing an old version.
- AGPL-3.0: fine for private personal use; a public modified hosted copy must publish its source.
- Not checked yet: the moving-pulley "half weight" convention (probably a custom per-exercise note), and how fast the demo runs on the user's phone (the user can open the demo link to test).

## Small personal PWAs that sync to a private GitHub repo (same idea as our design)
All four have **no license file**, so their code is "all rights reserved": we can learn the patterns, not copy the code. All are recent (2026), small, and probably built with AI help; 0 stars, so no outside users have tested them.

### Arnas-dev/gym-tracker ★★★ (patterns; closest UX to the user's sheet)
https://github.com/Arnas-dev/gym-tracker (created 2026-12-03; app.js 51 KB + core.js 27 KB, no build, no framework)
- Home shows the **next day of the rotation**. In a workout, one exercise is open at a time, one line per set: last time's numbers, kg, reps, a check. An unchanged set is one tap; the tap starts the rest timer.
- Next-weight hint with the rule written out: up a step when the first set hit the top and later sets were at most 2 reps behind; step 2, 2.5 or 5 kg; the user can type over it for odd machine steps.
- **"What the weight means" per exercise**: total, per side, or per hand, stored with each logged exercise (`load`). This is the same problem as the user's conventions (dumbbells logged as the total, moving pulley logged as half).
- **Swap** an exercise for this workout only when a machine is taken; "+ Add exercise" for one workout or for the plan from then on.
- Rest time default by position (2:30 for the first two exercises, 1:15 after), override per exercise.
- Sync: one JSON file in a separate private repo, fine-grained token with Contents read/write on that repo only; plan edits carry `updatedAt`, newest plan wins. "Test connection" button shows the exact error.
- Pure logic in `core.js` (merge, rotation, hints, CSV) with 30 KB of Node tests.

### grabowskit/workout-tracker ★★★ (patterns; best sync design found)
https://github.com/grabowskit/workout-tracker (created 2026-12-09; 65 KB JS total, plain ES modules, no build, no dependencies)
- Writes go to IndexedDB first, then sync in the background.
- **Log entries are append-only JSONL files, one per device per month** (`entries/...jsonl`). Two devices never write the same file, so log writes cannot conflict at all. Only `prefs.json` (exercise list, settings) is shared; it merges per exercise by `updatedAt`, and local pending edits are re-applied on top of the remote copy, so a conflict never loses them.
- Pull: Git Trees API `?recursive=1`, then fetch only blobs whose sha changed (`gh.blob(sha)`); same as StackEdit.
- Push: `putWithRetry` rebuilds the file from the cached text; on 409/422 it re-reads the file and rebuilds once.
- Triggers: start, window focus, `online` event, page visible again, every 5 min while visible, and 5 s after the last local change (debounce).
- One syncing tab per browser with `navigator.locks.request(...)` (the Web Locks API; simpler than StackEdit's localStorage lock).
- Error text per status: 0 = offline; 401 = token rejected or expired; 403/404 = token cannot write (check Contents permission).
- Reads the `github-authentication-token-expiration` response header to show when the token ends.
- `fetch(..., {cache: 'no-store'})` on every call (same trap as TiddlyWiki).
- Tests: Node unit tests for the merge rules, and a Playwright end-to-end test against an in-memory fake GitHub API (`tests/e2e_fake_github.py`).

### jka347/lift ★★
https://github.com/jka347/lift (created 2026-08-16) Single-user workout PWA on GitHub Pages; syncs through a **private Gist** with a fine-grained token that has only the Gists permission. The first device creates the gist; later devices find it by file name. The program is data in the gist (edited as raw JSON).
- Note: a fine-grained token with "Gists" gives access to ALL the user's gists, not to one repo. A repo-scoped token is narrower.

### Shiplusheba/ironlog ★
https://github.com/Shiplusheba/ironlog One HTML file, vanilla JS, service worker, localStorage; sync to a private repo with a **classic token with `repo` scope** (that gives write access to every repo of the account: avoid). Has a muscle recovery view.

### 0xovo/opengym-lean ★★
https://github.com/0xovo/opengym-lean A fork of openGym with the gym check-in card and the AI coach taken out. Local mode in the browser by default; optional sync with the user's own free Firebase project + a small sync server on Vercel. Still large (25 MB of JS in the repo, exercise data included). Shows that openGym can run with no own server, but the swap needed Firebase + Vercel.

## Other complete apps (checked, not a base for us)

### astashov/liftosaur ★★ (hosted app option, and progression ideas)
https://github.com/astashov/liftosaur (806 stars, AGPL-3.0, TypeScript, last push 2026-12-09)
- PWA (plus thin Android/iOS wrappers); offline mode; muscle map per day or program; graphs.
- **Liftoscript**: progression written as small scripts per exercise ("for coders"); a simple editor for basic progression/deload.
- Sync needs an account on liftosaur.com; the server is AWS Lambda + DynamoDB + S3, deployed with CDK and tied to the liftosaur.com domain. Self-hosting is hard by the author's own words.
- Use for us: as a ready hosted app the user could try. Not a base to fork. (Premium terms not checked.)

### InlitX/GymMane ★★ (Android only)
https://github.com/InlitX/GymMane (2458 stars, GPL-3.0, last push 2026-12-11)
- Offline Android gym log: tap muscles on a body map to get a session; routines, weekly plans and **rotations**; progression per exercise, deloads; rest timer; plates per side.
- CSV export, ZIP backup; imports from Hevy, Strong, Liftosaur, FitNotes, openGym and more. Phone/PC sync only through Syncthing to a self-hosted server.
- Fit: good on a low-end Android phone (native), but no PC app and no simple free sync.

### brandonp2412/Flex ★ (was Flexify)
https://github.com/brandonp2412/Flex (461 stars, MIT, Flutter, last push 2026-12-11)
- Offline-first; Android, Windows (Microsoft Store), Linux. Weights, reps, cardio, rest timer, graphs. No sync between devices found in the README.

### hamzaamry/hevier ★★ (muscle volume ideas)
https://github.com/hamzaamry/hevier (8 stars, AGPL-3.0, Android). Body graph of **this week's sets per muscle in research-based zones** (below maintenance to growth), muscle distribution radar, push/pull balance warning, recovery map. Muscle data credited to openGym. Good ideas for our "Mapa / Semana" screen.

### Self-hosted servers (rejected: need a running server)
wger-project/wger (7389 stars, Django, AGPL; has an exercise DB with muscle SVGs), TraceApps/lifttrace (Docker; uses wger + free-exercise-db), jovandeginste/workout-tracker (running/cycling), Cawlumm/lyftr, gymcoach-app/gymcoach.
