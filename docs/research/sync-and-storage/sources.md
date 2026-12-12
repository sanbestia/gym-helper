# Sources

Verdict: ★★★ primary/official and on point, ★★ useful, ★ weak or third-party.

## Batch 1 (2026-12-10)

- [Local-first software (Ink & Switch)](https://inkandswitch.com/local-first/): essay, ★★★ the reference text. Device copy is primary; servers only sync and back up. CRDTs (Automerge) as a base; prototypes showed offline use works well.
- [Local-first software (Wikipedia)](https://en.wikipedia.org/wiki/Local-first_software): overview, ★★ background only.
- [web.dev: PWA offline data](https://web.dev/learn/pwa/offline-data): official guide, ★★★ IndexedDB is the store for structured PWA data.
- [Microsoft Edge: PWA offline](https://learn.microsoft.com/en-nz/Microsoft-edge/progressive-web-apps/how-to/offline): official guide, ★★ IndexedDB does not block the main thread; Web Storage only for small data.
- [Google Drive: store app-specific data (appDataFolder)](https://developers.google.com/workspace/drive/api/guides/appdata): official API docs, ★★★ hidden folder only the app can see; scope drive.appdata; data in the user's own Drive.
- [drivestash (npm)](https://www.pkgstats.com/pkg:drivestash): library listing, ★★ exact pattern: JSON docs in IndexedDB synced to Drive appDataFolder; sync on `online` and visibility change; per-record last-write-wins. Not verified on its own repo.
- [PouchDB](https://pouchdb.apache.org/): official, ★★★ browser DB that syncs with any CouchDB-compatible server; offline then sync.
- [PouchDB adapters](https://pouchdb.apache.org/adapters.html): official, ★★ tested against CouchDB 2.x/3.x and Cloudant.
- [IBM Cloudant free (Lite)](https://www.ibm.com/products/cloud/free/nosql-database): vendor page, ★★ Lite plan 1 GB; page undated, check terms.
- [Offline first with CouchDB and PouchDB in 2025 (Neighbourhoodie)](https://neighbourhood.ie/blog/2025/03/26/offline-first-with-couchdb-and-pouchdb-in-2025): practitioner blog, ★★ the stack is still in use in 2025.
- [Free CouchDB hosting roundup (HostAdvice)](https://hostadvice.com/web-hosting/couchdb-hosting/free/): commercial roundup, ★ free tiers fit small projects.
- [remoteStorage protocol](https://remotestorage.io/protocol): protocol page, ★★ user-owned storage over plain HTTP (GET/PUT/DELETE + ETags), OAuth; remotestorage.js also talks to Dropbox and Google Drive.
- [remoteStorage IETF draft](https://datatracker.ietf.org/doc/draft-dejong-remotestorage/): spec, ★★ still an Internet-Draft (version dated Dec 2025).
- [PowerSync](https://powersync.com/): vendor, ★★ backend-DB to SQLite sync engine. Third-party listing says free projects are deactivated after 1 week of inactivity (not verified).
- [PowerSync review (makerstack)](https://makerstack.co/reviews/powersync-review/): third-party, ★ free tier numbers conflict.
- [ElectricSQL posts (dev.to)](https://dev.to/0012303/electric-sql-has-free-local-first-sync-build-offline-first-apps-with-postgres-and-sqlite-2g6): promotional, ★ no reliable free-tier terms found.
- [Syncthing-Fork (F-Droid)](https://f-droid.org/en/packages/com.github.catfriend1.syncthingfork): app store, ★★ Syncthing on Android, maintained (2026 release).
- [Syncthing forum, Android](https://forum.syncthing.net/c/support/android/14): forum, ★★ 2026 threads: stalls, autostart problems, a Play Protect warning.
- [Syncthing-Android FAQ](https://www.github.com/syncthing/syncthing-android/wiki/Frequently-Asked-Questions): official wiki, ★★ folder setup warnings. Note: Syncthing syncs files; a PWA in a browser cannot read those files directly.

## Batch 2 (2026-12-10)

- [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing): official, ★★★ free plan: SQLite-backed Durable Objects, 100,000 requests/day, 5 GB stored; over a limit = errors, no bill.
- [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits): official, ★★ per-object cap on free: 1 GB vs 10 GB in a release note (conflict).
- [Durable Objects free tier changelog (2025-04-07)](https://developers.cloudflare.com/changelog/post/2025-04-07-durable-objects-free-tier/): official, ★★ free tier exists since April 2025.
- [Apps Script web apps guide](https://developers.google.com/apps-script/guides/web): official, ★★★ doGet/doPost serve a published URL; a sheet can act as a JSON API.
- [Sheets API usage limits](https://developers.google.com/sheets/api/limits): official, ★★ 300 reads/min per project, 60 per user; 180 s per request.
- [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas): official, ★★ quotas by account type; exact web-app numbers not in snippet.
- [labnol: GET and POST in Apps Script](https://labnol.org/code/19871-get-post-requests-google-script): tutorial, ★★ pattern for JSON bodies.
- [PocketBase FAQ](https://pocketbase.io/faq/): official, ★★★ self-host only; points to Oracle Always Free and Google Cloud free tier for hobby apps.
- [Oracle Always Free resources](https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm): official, ★★ free for life of the account, no SLA, card needed to verify; you patch and back up yourself.
- [openGym (GitHub)](https://github.com/DuarteSantos8/openGym): open-source gym tracker, ★★★ very close to this project: self-hosted, data as JSON files in a folder you own, two devices merge instead of overwrite.
- [Fitness Zettel](https://www.github.com/avgrad/fitness-zettel): open-source PWA, ★★ Dexie (IndexedDB) on the device, hosted on GitHub Pages, no sync.
- [Liftosaur README](https://raw.githubusercontent.com/astashov/liftosaur/master/README.md): open-source PWA, ★★ heavier: AWS Lambda + DynamoDB + S3.
- [PWA fitness tracker on Firebase (dev.to)](https://dev.to/olli_angermann_2e001d1fe2/i-built-a-pwa-fitness-tracker-with-ai-that-supports-86-sports-as-a-solo-developer-35ip): solo dev write-up, ★★ Firebase Auth + Firestore is the common managed choice.
- [Dropbox JS SDK](https://fr.github.com/dropbox/dropbox-sdk-js): official SDK, ★★ browser apps must use OAuth PKCE; no built-in offline.
- [Dropbox forum: offline HTML/JS app](https://www.dropboxforum.com/discussions/101000014/using-dropbox-offline-with-htmljs-webmapping-app-ipad/293737): vendor forum, ★ old (2018): build your own cache, queue and conflict handling; use list-folder + cursor.
- [Deno KV reference](https://docs.deno.com/deploy/reference/deno_kv.md): official, ★★ still documented (June 2026); free numbers unclear.
- [Deno pricing](https://deno.com/pricing): official, ★ snippet only shows a $0 plan; KV limits not confirmed.

## Batch 3 (2026-12-10)

- [GitHub REST API rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api): official, ★★★ 5,000 requests/hour per user for personal tokens; max 500 content-creating requests/hour. One person needs a few per session.
- [Firestore Lite Web SDK](https://firebase.google.com/docs/firestore/solutions/firestore-lite): official, ★★★ Lite is small but has NO offline cache; offline needs the full SDK.
- [Trim JS bundles with Firestore Lite (Firebase blog 2023)](https://firebase.blog/posts/2023/03/trim-javascript-bundles-firestore-lite): official blog, ★★ full Firestore load in a demo ~295 KB (raw); Lite much smaller.
- [Firebase JS SDK size report (PR #9331)](https://github.com/firebase/firebase-js-sdk/pull/9331): CI report, ★★ full Firestore bundles ~224-286 kB per use case; Lite ~83-112 kB.
- [Turso sync usage docs](https://docs.turso.tech/sync/usage): official, ★★ local SQLite + explicit push()/pull(); conflicts "last push wins"; browser via @tursodatabase/sync-wasm on OPFS.
- [Turso: building local-first apps guide](https://turso.tech/blog/building-local-first-apps-the-complete-guide-to-offline-first-database-sync): vendor blog, ★★ same model; browser maturity not confirmed.
- [Turso offline sync public beta](https://turso.tech/blog/turso-offline-sync-public-beta): vendor blog, ★ older: browser support was "planned".
- [Google Identity Services: authorizing for web](https://developers.google.com/identity/oauth2/web/guides/overview): official, ★★★ browser token model: access token ~1 h, no automatic refresh; app must request a new token (may need a user tap).
- [Google: using the token model](https://developers.google.cn/identity/oauth2/web/guides/use-token-model?hl=en): official, ★★ tokens short-lived; requestAccessToken() after user gesture.
- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing): official, ★★★ free: 10 GB-month, 1M writes, 10M reads per month.
- [Workers KV pricing](https://developers.cloudflare.com/kv/platform/pricing): official, ★★★ free: 100k reads/day, 1,000 writes/day, 1 write/s per key.

## Added 2026-12-12 (multi-user question)
- [D1 pricing (Cloudflare docs)](https://developers.cloudflare.com/d1/platform/pricing/): official docs, ★★★. Workers Free: 5 million rows read and 100,000 rows written per day, 5 GB storage per account; limits reset at 00:00 UTC.
- [D1 limits (Cloudflare docs)](https://developers.cloudflare.com/d1/platform/limits/): official docs, ★★★. 500 MB per database on Free, 10 databases per account.
- [D1 free tier limit enforcement, 2026-09-01 (Cloudflare changelog)](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/): official changelog, ★★★. Since 2026-09-01, Free-plan queries fail after the daily read or write limit.
- [Cloudflare Zero Trust plans](https://www.cloudflare.com/plans/sase-zero-trust.md): official pricing, ★★. Free plan for up to 50 users; Access login with email code or an identity provider such as Google. Whether Access gates a Pages site: not confirmed in the developer docs yet.
- [Migrate from Pages to Workers (Cloudflare docs)](https://developers.cloudflare.com/workers/static-assets/migrate-from-pages/): official docs, ★★★. Workers serve static assets before the Worker script; config moves to an `[assets]` block.
- [Pages and Workers are converging (Cloudflare blog)](https://blog.cloudflare.com/pages-and-workers-are-converging-into-one-experience/): official blog, ★★★. New projects should start with Workers, which serve static assets and server code. Static asset requests are free.
- [Workers vs Pages compatibility matrix](https://developers.cloudflare.com/workers/static-assets/compatibility-matrix): official docs, ★★. Some gaps (Smart Placement with assets, partial custom headers/redirects); none matter for this app.
- [Cloudflare Access for Workers (docs)](https://developers.cloudflare.com/workers/configuration/cloudflare-access/): official docs, ★★★. "Enable Cloudflare Access" on a workers.dev or preview URL protects every domain of the Worker, previews included.
- [One-click Access for Workers, 2025-10-03 (changelog)](https://developers.cloudflare.com/changelog/2025-10-03-one-click-access-for-workers): official changelog, ★★★. The button is in the Worker's Domains & Routes settings.
- [Vitest integration configuration (Cloudflare docs)](https://developers.cloudflare.com/workers/testing/vitest-integration/configuration/): official docs, ★★★. `@cloudflare/vitest-pool-workers` runs tests in the Workers runtime; `readD1Migrations` + `applyD1Migrations` load the real D1 migrations into a local test database.
