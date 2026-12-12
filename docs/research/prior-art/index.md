# Prior art for the gym helper app (2026-12-11)

Question from the user: before building, find existing repos and polished code for every part of the design.

| File | Subject |
|---|---|
| `apps.md` | Complete gym tracker apps: openGym, the small GitHub-synced PWAs, Liftosaur, GymMane, Flex, hevier |
| `sync-github.md` | Code that reads/writes GitHub from a browser: Sveltia CMS, StackEdit, TiddlyWiki, gitrows, and the gym PWAs |
| `muscle-map.md` | Body map SVG libraries and the user's own map |
| `parts.md` | Storage, charts, GitHub client, service worker, xlsx import, exercise data, progression, workout UX, licenses |

## Verdict
1. **No existing app fits all constraints** (free sync phone + PC, light on a low-end phone, the user's rotation and weight conventions). openGym has almost every feature, but it needs its own server for sync and preloads ~4 MB of JS (1.1 MB gzip). Cheap test before we build: the user opens `https://opengym.ch/demo/` on the phone.
2. **Our sync design is confirmed by prior art**, with these upgrades:
   - Log = **append-only JSONL files, one per device per month** (grabowskit). An edit appends a newer version of the record with the same id; a delete appends a tombstone; reading keeps the newest per id. Log writes can never conflict.
   - Plan = one shared JSON file, merged per item by `updatedAt`; local pending edits are re-applied on top (grabowskit, openGym).
   - Pull with the Git Trees API, fetch only changed blobs (StackEdit, Sveltia, grabowskit).
   - `cache: 'no-store'` on every call (TiddlyWiki, grabowskit; tested: GitHub sends `max-age=60`).
   - `navigator.locks` so only one tab syncs (grabowskit).
   - Setup link that pre-fills the fine-grained token form (Sveltia); token end date from the `github-authentication-token-expiration` header (grabowskit).
   - If a push ever needs several files at once: GraphQL `createCommitOnBranch` with `expectedHeadOid` (Sveltia).
3. **Libraries**: `idb` + `uPlot` + the user's SVG (or `body-muscles`) + a hand-written service worker. The app stays near the ~150 KB target.
4. **UX to copy as patterns**: see `parts.md` (one-tap unchanged set, weight meaning per exercise, swap when a machine is taken, weekly sets per muscle in zones).
