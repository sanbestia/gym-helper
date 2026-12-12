# Prior art: libraries and patterns for each part of the app

Sizes: bundlephobia API, 2026-12-11 (min = minified, gz = gzip). Our target for the whole app is under ~150 KB.

| Part | Best option found | Size (gz) | License | Alternatives and why not |
|---|---|---|---|---|
| Local storage (IndexedDB) | `idb` (jakearchibald/idb, 7454 stars) | 1.5 KB | ISC | Dexie 30.4 KB (more features than needed); localStorage (openGym uses it; 5 MB cap, sync API blocks the page) |
| Charts (Progreso) | `uPlot` (leeoniya/uPlot, 10713 stars) | 21.3 KB | MIT | Chart.js 71.9 KB, frappe-charts 27.1 KB; or a hand-made SVG line (a few KB) |
| Muscle map | the user's own SVG; else `body-muscles` | ~0 / 9.9 KB | user's / Apache-2.0 | `muscle-graph` 61.8 KB; see `muscle-map.md` |
| GitHub API client | thin `fetch` wrapper, ~70 lines (pattern: grabowskit `github.js`, 2.6 KB raw) | ~1 KB | ours | `@octokit/core` 7.1 KB, `@octokit/rest` 19.2 KB; `isomorphic-git` 65.5 KB and **needs a CORS proxy** for github.com (its README) |
| Offline (service worker) | hand-written `sw.js` (Arnas-dev: 1.3 KB) or `vite-plugin-pwa` (Workbox, build-time; `workbox-window` 2.3 KB) | 1-3 KB | MIT | none |
| xlsx import | one-time Python script on the PC (the parser from the analysis), output = JSON files for the data repo | 0 in the app | ours | in-app: `read-excel-file` 9.8 KB; `xlsx` (SheetJS) 136 KB, `exceljs` 250 KB: too big for one use |
| Exercise data | our own ~25 exercises with muscles from the earlier web research | 0 | ours | `free-exercise-db` (yuhonas, 2238 stars, Unlicense, 800+ exercises with `primaryMuscles`/`secondaryMuscles`): reference only; openGym's 5,632-exercise file is 1.2 MB |

## Progression logic
- Our rule is specific (per-set weights; all sets complete → first set up one step; mixed → raise the next lower set; failed → keep). No library does exactly this; it is ~50 lines of pure functions with tests.
- Prior art to read before writing it: openGym `frontend/src/lib/progression.js` (linear, double, triple progression, deload on stalls; AGPL-3.0), Arnas-dev `core.js` hint rule (up a step when the first set hits the top and later sets are at most 2 reps behind; step 2/2.5/5 kg, user can type over it; no license), Liftosaur "Liftoscript" (progression as a tiny script per exercise).
- Idea worth taking from Arnas-dev: write the reason next to the suggested weight ("up: all sets done last time").

## Workout screen UX
- Arnas-dev/gym-tracker: one exercise open at a time; each set line shows last time's numbers; an unchanged set is one tap, which also starts the rest timer.
- "What the weight means" per exercise (total / per side / per hand), stored with each log. For this user: dumbbells = total of both; moving pulley = stack / 2.
- Swap an exercise for one workout when a machine is taken (Arnas-dev, openGym backup exercise).
- openGym: screen stays awake during a workout; rest-timer flash for loud gyms; pre-filled weights.

## Muscle volume views
- hevier: this week's sets per muscle in zones (below maintenance → growth). openGym: volume, recovery, untrained. Both match our "Mapa / Semana" idea, using the weekly set counts from the plan analysis.

## License note
- AGPL-3.0 code (openGym, Liftosaur, hevier, LiftLog) can be copied only if our app is also AGPL-3.0. For a personal app with public source this is allowed, but it must be a decision, not an accident.
- Repos with no license (Arnas-dev, grabowskit, jka347, ironlog): patterns only, no code.
