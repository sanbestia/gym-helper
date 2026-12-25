# gym-helper

A small offline web app to plan and log gym sessions, on an Android phone and on a computer, with the same data on both. It replaces a personal training spreadsheet. The app is in English or in Rioplatense Spanish (a choice in Settings; English is the default); the code and docs are in English.

**Status:** live since December 2026. Each merge to `main` deploys after the tests pass and the owner approves it ([`docs/design/deploy.md`](docs/design/deploy.md)). Only invited people can use it (Cloudflare Access).

## How it works
- The app is plain HTML, CSS and JavaScript, with no build step. It works offline and saves each change on the device first.
- One Cloudflare Worker serves the app and a small sync API. The data is in Cloudflare D1, with a daily copy in a private R2 bucket ([`docs/design/backup.md`](docs/design/backup.md)). Cloudflare Access handles the login.
- Details: [`docs/design/`](docs/design/index.md). The order of the work: [`docs/design/build-order.md`](docs/design/build-order.md).

## Develop
Needs Node 22.19 or later (for Wrangler).

    npm ci
    npm test                  # unit tests
    npm run test:screens      # the screens in Chromium, at phone and computer size
    npx wrangler dev          # the app at http://localhost:8787

`npm run test:screens` needs `npx playwright install chromium` once. Without the Cloudflare Access settings, `wrangler dev` answers 503 to the sync calls, and the screens still work with the data on the device.

The one-time import of the owner's spreadsheet is in `tools/import/` ([`docs/design/import.md`](docs/design/import.md)).

The clickable mockup is in `docs/design/mockup/`. It needs the owner's private data files, which are not in this repo; without them it shows a note.

## Privacy
This repo is public, so it holds no personal data: no training plan, no history, no secrets. `.gitignore` lists the private paths, and a test fails if git tracks one of them. Security reports: [`SECURITY.md`](SECURITY.md).
