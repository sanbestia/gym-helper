# Speed: what the user waits for

Measured on 2026-12-14 with Playwright on `wrangler dev`, phone size (360×800), with made-up data at the owner's real size: 245 sessions of 7 exercises × 3 sets, 63 exercises, 5 routines. The phone is emulated as a mid-range one: CPU 4× slower (Chrome DevTools throttling) and a slow 4G line (150 ms latency, 1.6 Mbit/s down, 0.75 Mbit/s up). The script was `test/e2e/zz-audit.spec.js` (not committed).

Limits of the method:
- The network emulation applies to the page, not to the service worker's own requests.
- `wrangler dev` runs the API and D1 on this PC. In production each API call also goes through Cloudflare Access and to D1 in ENAM (eastern North America). The live login redirect answered in 40 to 55 ms from this PC (5 tries); the real API time was **not measured**, because it needs the owner's login.
- A real phone was not measured.

## Openings

| Moment | Time | Rating (web.dev thresholds) |
|---|---|---|
| First opening ever, first paint ("Cargando tu rutina…") | 644 ms | good (FCP < 1.8 s) |
| First opening ever, empty state on screen | 1.76 s | good |
| Bytes moved by the first opening (all app files, gzip) | 66 KB | small |
| Later openings, first paint (from the service worker) | 96 to 124 ms | good |
| Later openings, routine on screen | 365 to 480 ms | good |
| Opening with no network | 94 ms | good |

Note: the 66 KB includes the service worker's install of every app file. The files of the first screen alone (the HTML, the CSS and every module that `app.js` imports) are 57.4 KB gzip (gzip -9), under the 60 KB limit of AGENTS.md with 2.6 KB to spare. uPlot (23 KB gzip) and the body map (2 KB) load only when they are needed. The margin is small: the next screens or features will pass the limit unless a screen module moves to a lazy import.

## Taps and screen changes (slow phone, full data)

| Action | Tap to result on screen |
|---|---|
| Mark a set (first tap of the session) | 184 ms (event 112 ms) |
| Mark a set (later taps) | 74 to 104 ms (events 16 to 40 ms) |
| Open Registro | 142 ms |
| Open Evolución (list of 63 exercises) | 190 ms |
| Open one Evolución chart (loads uPlot the first time) | 309 ms |
| Type in the Evolución search | about 45 ms for each letter |
| Open Rutinas | 77 ms |
| Open Músculos (loads the body map the first time) | 87 ms |
| Back to Nueva sesión | 55 ms |

Long tasks: two of about 100 ms (the first redraw of Nueva sesión and the first tap). INP threshold for "good" is 200 ms; every interaction is under it.

## First sync of all the data

| Moment | Time |
|---|---|
| Push of all 245 sessions from one device | 0.85 s (local server) |
| New device: open to routine on screen, slow phone | 2.2 s (pull of 280 KB of JSON before compression) |

## Verdict

Speed is not a problem at today's size. Every interaction is under 200 ms on a slow phone, and every opening after the first one is under 0.5 s because the app comes from the device. No speed fix is worth doing now. The data grows by about 80 sessions a year, so these numbers stay fine for years; the first sync on a new device grows with it (see `network.md`, finding N1).
