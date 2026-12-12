# Build order

One draft pull request for each step. Each step ends with its tests green in CI. The owner approves each merge; from step 3, a merge to `main` deploys after the owner's approval in the `production` environment.

| PR | Content | Tests |
|---|---|---|
| 0 | Repo setup: README, AGENTS.md, SECURITY.md, CI (tests and secret scan), Dependabot | No tracked personal file |
| 1 | Pure logic in `public/js/shared/`: rotation, progression rule (with cardio), the "update the routine?" changes, merge, the coverage rule | vitest, with sample plans |
| 2 | The Worker and D1: migrations, the Access token check, the one data-access module, `GET /api/me`, `GET` and `POST /api/changes` | Workers runtime: 401 without a valid token, user A cannot read user B, a sync round trip changes nothing the second time |
| 3 | Deploy: the deploy job (migrations, then the Worker) in the `production` environment, and the owner's one-time setup (`deploy.md`): D1, the API token, Access in front. The first live URL | The deploy job's log; `GET /api/me` answers on the live URL after the Access login |
| 4 | The app shell: manifest, service worker, the device store (IndexedDB), and Nueva sesión | Playwright at 360 × 800 and 1280 px, offline reload, the 60 KB budget |
| 5 | Sync on the device and Ajustes | Sync between two browsers, the expired login, offline start |
| 6 | Registro, Evolución, Rutinas, Músculos, and the one-time import of the owner's sheet | Playwright for each screen; the import checks of `import.md` |

The owner's plan and history reach D1 only through the import (step 6) and the app itself; they never enter git.
