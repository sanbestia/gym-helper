# Technology

Goal: light on a mid-range Android phone. Small download, little JavaScript, no work in the background.

| Part | Choice | Size (gzip) | Reason |
|---|---|---|---|
| UI | Plain HTML, CSS and JavaScript modules, no framework, no build step | ~0 KB framework | Nothing to parse at start but our own code |
| Device storage | `idb` (copied into the repo) | 1.5 KB | Thin promise layer on IndexedDB |
| Charts (Evolución) | `uPlot` (copied into the repo), loaded only when Evolución opens | 21 KB | Small and fast for line charts |
| Muscle map (Volumen) | The SVG of the user's own map page, loaded only when Volumen opens | SVG only | Already mapped to the user's muscles; hover is changed to tap |
| API calls | Our own small `fetch` wrapper | ~1 KB | Two endpoints (`/api/changes`, `/api/me`) |
| Offline | Our own service worker, versioned cache of the app files | ~1 KB | Opens with no signal |
| Server | One Cloudflare Worker: static assets + `/api` | not sent to the phone | Cloudflare recommends Workers with static assets for new projects |
| Database | Cloudflare D1 (SQLite) | not sent to the phone | Free plan; `user_id` in every table, so more users are possible |
| Login | Cloudflare Access in front of the Worker | none | No login code; free for up to 50 users |

**Budget:** the first screen (Nueva sesión) loads at most ~60 KB gzip in total. Registro, Evolución, Rutinas and Volumen load the first time they open; the Spanish texts load only when Spanish is chosen. Rules: no animation loops, no polling except the 5-minute sync while the app is on the screen, no web fonts (system font).

## Repo

```
public/             the PWA files that the Worker serves (no build step; the folder name of the Cloudflare docs)
public/js/shared/   pure logic, no screen code; the browser and the Worker both import it
src/                the Worker: the API under /api (the name of the Cloudflare Workers template)
migrations/         the D1 migrations (the default folder of wrangler)
tools/import/       the one-time import of the xlsx (output is git-ignored)
test/               logic, worker and end-to-end tests (the name of the Cloudflare Workers template)
docs/               design and research
```

- The repo is **public** from the start (owner's decision, 2026-12-12). Nothing secret or personal goes into git, history included.
- Personal data is never in the repo: git ignores `private/`, `*.local.*` and `*.xlsx`. The owner's plan is personal data.
- Dev tools only (the phone gets none of them): `wrangler`, `vitest` with `@cloudflare/vitest-pool-workers`, `@playwright/test`.
- `AGENTS.md` is the instruction file; `CLAUDE.md` holds one line, `@AGENTS.md`.

## Tests
- **Logic (vitest):** rotation, progression rule (including cardio), the "update the routine?" changes, merge, import parser. The owner's coverage rule (every muscle has 1 focused exercise or 3 related exercises) is a logic function, tested with sample plans. The owner's plan is private, so CI never sees it.
- **Worker (vitest in the Workers runtime):** a local D1 with the real migrations; no valid token gives 401; user A cannot read user B; sync round trip changes nothing the second time.
- **End to end (Playwright, 360 × 800 and 1280 px):** the main flows, the empty, loading and error states, an offline reload, and sync between two browsers. The app has no code that depends on the screen size, only CSS, so the flows run at phone size and only the layout tests (tag `@both-sizes`, every screen) run at both. A run takes about half the time.
- **Static checks:** each exercise of a routine exists in the catalog, each muscle id exists in the map, the first screen is under the budget, and no personal file is tracked.
- **Before each release:** a manual check on the Android emulator (`Gym_Phone_360dp`, 360 × 800 dp), and at the end on the owner's phone.

## CI/CD (GitHub Actions)
- **Each pull request:** all the tests and a secret scan. A preview version for each pull request waits for its own D1 database (`deploy.md`).
- **Deploy:** on each merge to `main`, apply the D1 migrations, then deploy the Worker. The deploy job runs in a GitHub `production` environment with the owner as required reviewer, so nothing deploys without the owner's approval. (Required reviewers are free on public repos only.)
- **Hardening (the repo becomes public):** fork pull requests run with `pull_request` and get no secrets; every action is pinned to a commit SHA; `GITHUB_TOKEN` is read-only unless a job needs more; the Cloudflare token can deploy only this app; CI scans for secrets and for tracked personal files. Details: `docs/research/security/public-repo.md`.
- The Cloudflare API token and account id are secrets of the `production` environment, so only the approved deploy job can read them. The owner creates them: `deploy.md`.
