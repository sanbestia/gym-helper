# Storage options

## Found in batch 1
- **Google Drive appDataFolder:** free (counts against the user's 15 GB Drive), hidden from the user, only this app can read it, no inactivity pause. Needs Google OAuth in the browser (token refresh on a phone needs care).
- **IBM Cloudant Lite (CouchDB):** 1 GB free; check current terms.
- **remoteStorage servers:** user-owned; few providers; protocol still a draft.
## Found in batch 2
- **Cloudflare Durable Objects (SQLite):** free plan, 100k requests/day, 5 GB; one object per user is a natural fit for one person. Needs a Worker (same as D1).
- **Google Sheets + Apps Script:** the sheet itself is the database; free; per-minute quotas far above one person's use; each call is slow (seconds). Good if the user wants to keep seeing the data as a sheet.
- **PocketBase on Oracle Always Free:** a full backend with auth and realtime on a free VM for life; but you patch, secure and back up a server yourself.
- **Dropbox app folder:** like Drive appDataFolder; OAuth PKCE; build your own offline queue and merge.
- **Deno KV:** still exists; current free limits not confirmed.
- **What similar gym apps do:** openGym keeps JSON files in a folder you own and merges two devices; Fitness Zettel keeps data only on the device; Liftosaur uses AWS; many solo apps use Firebase.
## Found in batch 3
- **GitHub repo:** 5,000 API requests/hour per user; far above need.
- **Firestore:** the offline cache exists only in the full SDK (~220-290 kB), larger than the whole planned app; Lite has no offline.
- **Turso:** now has a browser sync package (SQLite in OPFS, push/pull, last push wins); browser maturity unclear; company joining Supabase.
- **Google Drive appDataFolder:** token lasts ~1 h with no silent refresh in the browser, so the phone would often ask to sign in again before a sync.
- **Cloudflare R2 / KV:** R2 free 10 GB with a Worker; KV free has only 1,000 writes/day (enough for one person, but per-key 1 write/s).

## Comparison (2026-12-10)

Need: one person, ~10k rows, phone (low-end) + PC, offline at the gym, free, must survive breaks of 3+ months.

| Option | Free, no pause | Own server needed | Offline/sync code to write | Phone weight | Login on phone | Backups |
|---|---|---|---|---|---|---|
| GitHub private repo (JSON files) | yes | no | merge per record (ours) | tiny (fetch) | paste token once | every commit, forever |
| Cloudflare D1 / Durable Objects + Worker | yes | yes (small Worker) | sync endpoint + merge (ours) | tiny | own key once | 7 days + exports |
| Turso (browser sync package) | yes | no | little: push/pull built in | SQLite WASM (larger) | DB token once | 1 day PITR on free |
| Firestore | yes (quotas) | no | none: offline cache built in | ~220-290 kB SDK | Google login | export manually |
| Google Drive appDataFolder | yes | no | merge per record (ours) | small | Google token ~1 h, re-prompts | Drive file versions |
| Google Sheets + Apps Script | yes | no (script) | queue + merge (ours) | tiny | Google login | sheet history |
| PouchDB + Cloudant Lite | 1 GB, terms unclear | no | none: replication built in | PouchDB lib | Cloudant key | manual |
| PocketBase on Oracle Always Free | yes | yes (a VM you maintain) | SDK helps | small | own login | you set them up |
| Supabase / MongoDB Atlas / PowerSync | NO: pause after 7 / 30 / ~7 days idle | | | | | |
| Syncthing | yes | no | n/a | n/a | n/a | a browser PWA cannot read synced files |

Recommendation: GitHub private repo (fewest parts, permanent history). Runner-up: Cloudflare D1 + Worker (real DB, smallest syncs). Firestore only if writing no sync code matters more than app size.
