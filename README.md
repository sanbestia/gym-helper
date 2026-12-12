# gym-helper

A small offline web app to plan and log gym sessions, on an Android phone and on a computer, with the same data on both. It replaces a personal training spreadsheet. The app is in Rioplatense Spanish; the code and docs are in English.

**Status:** design done, app in progress. Only invited people can use it (Cloudflare Access).

## How it works
- The app is plain HTML, CSS and JavaScript, with no build step. It works offline and saves each change on the device first.
- One Cloudflare Worker serves the app and a small sync API. The data is in Cloudflare D1. Cloudflare Access handles the login.
- Details: [`docs/design/`](docs/design/index.md). The order of the work: [`docs/design/build-order.md`](docs/design/build-order.md).

## Develop
Needs Node 22 or later.

    npm ci
    npm test

The clickable mockup is in `docs/design/mockup/`. It needs the owner's private data files, which are not in this repo; without them it shows a note.

## Privacy
This repo is public, so it holds no personal data: no training plan, no history, no secrets. `.gitignore` lists the private paths, and a test fails if git tracks one of them. Security reports: [`SECURITY.md`](SECURITY.md).
