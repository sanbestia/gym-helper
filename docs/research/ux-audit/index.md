# UX audit, 2026-12-14

The owner asked: what does the user see from the moment the app opens, how long does each part take, and is the experience bad when a part is randomly slow? This audit answers with measurements on made-up data at the owner's real size, plus a review of the code and the screens. The run had a fixed time limit (until 05:00), so the list of what was not covered is at the end.

## Files

- `performance.md`: openings, taps and screen changes, first sync, file sizes. Measured.
- `network.md`: slow, failing and missing network; the first sync on a new device.
- `updates.md`: what happens after a deploy; files of two versions; a start that fails.
- `screens.md`: layouts, the gym floor, and ideas.

## What the user sees, from the first opening

1. **First time on a device:** the browser goes to the Cloudflare Access login (Google, or an emailed code). After it, the app paints "Cargando tu rutina…" at about 0.6 s on a slow phone and installs its files for offline use (66 KB). Then the first sync downloads all the data: about 2 s on a slow phone, more on a bad line. **During that wait the screen says that there are no routines (N1).**
2. **Every later opening:** the app comes from the device: first paint at about 0.1 s, the routine at about 0.4 s, with or without network, and with or without a valid login. A sync runs behind it and the status line in the top bar says how it went.
3. **During the session:** a tap on a set answers in under 0.2 s on a slow phone. The network never blocks a tap. Changes upload 5 s after the last edit.
4. **After a deploy:** the old version runs for one more opening, with no notice (U1).

## Findings, by severity

| # | Finding | Severity | Fix size |
|---|---|---|---|
| N1 | A new device says "Todavía no tenés rutinas" while it downloads them | high | small |
| S1 | An unfinished session has no date: forgotten sessions merge into the next day | medium | small |
| U1 | No sign of a new version after a deploy | medium | medium (with U2) |
| U2 | The cache can mix files of two versions (inferred) | medium | medium |
| U3 | A failed start shows "Cargando tu rutina…" forever | medium | small |
| U4 | A failed lazy load (body map, chart) is never retried and shows nothing | low | small |
| S2 | Landscape: fixed bars leave half the screen | low | small |
| S3 | "· 2 de 2" starts a line on a phone | low | small |
| N2 | 30 s of "Sincronizando…" on a hanging line, then "Sin conexión" | low | none now |
| N3 | A pull redraw can close the keyboard while typing (inferred) | low | only if seen |
| S4 | A 0.3 s flash of "Cargando tu rutina…" | low | none |
| N4 | Console errors when offline | none | none |
| (fixed) | A new screen kept the scroll of the last one | was medium | fixed in PR #17 |

Speed itself is not a problem (`performance.md`). The one budget to watch: the first screen is 57.4 KB gzip of the 60 KB limit.

Suggested order: N1 and S1 first (small, and they protect the data), then U1 with U2 and U3 as one change to the update flow, then the low ones when their screens change.

Status: N1 and S1 are fixed by the branch `first-pull-and-draft-date`, U1, U2 and U3 by the branch `update-flow`, and S2, S3 and U4 by the branch `small-fixes` (2026-12-14). N2, N3, S4 and N4 need no change for now.

## About skills and research

No new skill was needed. The run used `cloudflare:web-perf` (metric thresholds), the antislop UI, accessibility and mobile checklists (already applied to each screen when it was built), and Playwright with Chrome DevTools throttling. A deeper comparison with other workout loggers would use the `design-review` skill; `docs/research/ui-patterns/` already holds some of that prior art.

## Not covered in this run

- A real phone, and the real API time through Access to D1 (needs the owner's login). A short checklist for the owner's phone would close this.
- A login that expires in the middle of a push (random delays with 500 errors over many syncs were tested: no data lost; the 401 was tested alone).
- The install flow and the app icon on Android, and the first Access login, by hand.
- A screen reader pass, 200% zoom, and a second person on the same device.
- A detailed text review of every message in the app.
