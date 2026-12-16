# Backup

Once a day the Worker copies the whole database into a private R2 bucket, as one SQL file that loads into an empty D1 database. Code: `src/backup.js`, started by the cron trigger in `wrangler.jsonc`.

## What runs
- **When:** every day at 06:00 UTC (03:00 in Buenos Aires), by the Worker's cron trigger. Cron times are UTC.
- **What:** every table with all its rows, for all users: the tables of `migrations/` and `d1_migrations`, which records the migrations that have run. D1's own tables (`_cf_*`) and SQLite's (`sqlite_*`) are left out. The file has the `CREATE TABLE` statements, then one `INSERT` for each row, then the indexes. The one row it does not copy is the database's `epoch` (`server_meta`): the file makes a new random one when it is loaded, so every device sees that the server is a restored copy (`sync.md`, "A restored server").
- **Where:** the bucket `gym-helper-backups`, as `backups/YYYY-MM-DD.sql` (the UTC day of the run). A second run on the same day writes nothing. Each file carries its row counts in its custom metadata (`rows`).
- **How long:** 90 days (owner's decision, 2026-12-14). After it writes today's copy, the run deletes the daily copies older than that. It deletes only keys of the form `backups/YYYY-MM-DD.sql`. A deleted account stays in the copies for 90 days.
- **Who can read it:** only the owner's Cloudflare account. The bucket has no public access and no custom domain, and the app has no route to it.

This is the one code besides `src/store.js` that reads the database, and the only code that reads the rows of every user. It runs only from the cron trigger, never from a request, and writes only to the bucket.

### Why this way
The Worker reads the tables through its D1 binding, so the backup needs no API token: no secret can leak. Two other ways were weighed:
- Cloudflare's D1 export API (`POST /accounts/{id}/d1/database/{id}/export`) builds the file on D1's side, but it needs an API token with D1 Edit stored as a Worker secret.
- A GitHub Action with `wrangler d1 export` needs that token plus R2 keys in GitHub.

D1 Time Travel is not a copy: it can only restore the live database in place, to a point in the last 7 days (Free plan).

### CPU limit
On Workers Free a cron run gets 10 ms of CPU. Waiting on D1 and R2 is not counted (Workers limits page). Building the SQL text is: a 3 MB copy (3,000 sessions of 1.5 KB) took about 8 ms on a desktop CPU, 300 sessions under 1 ms (2026-12-14). Past 1.5 MB the run logs a warning. When the copies get near that size, move to the D1 export API above, or to the Workers Paid plan.

## Limits: never 10% of the free tier
R2 bills only what passes its free tier each month: 10 GB-month of storage, 1 million Class A operations (put, list) and 10 million Class B operations (get, head). Deletes are free. Cloudflare has no spending cap, and its docs name no usage alert for R2 (2026-12-14), so the code holds the limits. Owner's rule (2026-12-14): the backup never reaches 10% of any of them. `BACKUP_LIMITS` in `src/backup.js`:

| Free tier | 10% | The backup's limit |
|---|---|---|
| Storage, 10 GB | 1 GB | at most 500 MB in the bucket, other files included; a copy of at most 5 MB; 90 copies |
| Class A, 1 million a month | 100,000 | one list and at most one put a run, one run a day, plus one list a day by the backup check (`observability.md`): about 93 a month |
| Class B, 10 million a month | 1 million | none: the backup never reads from the bucket |

- A copy that would pass the file limit or the bucket limit is not written. The run throws, so it shows as failed in Trigger Events, and nothing is deleted.
- A second run on the same day writes nothing.
- A list of more than 1,000 objects stops the run: the bucket would hold files that no one expected.
- Storage is billed by the peak of each day, so the limit holds at every moment. A GB is taken as 10^9 bytes, the smaller reading; the pricing page does not say.
- Tests: `test/worker/backup.test.js` counts every bucket call of 200 days of runs by price class (two runs a day: at most 3 Class A operations a day, no Class B, never more than 90 copies), and checks each limit and that the limits stay under 10%. `test/repo/backup-budget.test.js` checks the config and the code: one cron, at most once a day; one bucket; only the cron handler passes the bucket, only to the backup; and the backup calls only `list`, `put` and `delete`.
- Outside the code: keep the bucket private (no public development URL, no custom domain), because public reads are Class B operations that anyone could cause. Downloading a copy by hand is one Class B operation.

## Setup (the owner, once, before the merge)
The deploy fails while the bucket does not exist.

1. **R2.** Cloudflare dashboard, Storage & databases, R2, Overview: complete the checkout to add R2 to the account. It asks for a payment card; use above the free tier is billed, and Cloudflare has no spending cap. The limits below keep this backup far under the free tier.
2. **The bucket.** R2, Create bucket: name `gym-helper-backups`, location Automatic, default storage class **Standard** (the free tier covers only Standard). Leave public access off.
3. **The deploy token** needs no change: the "Edit Cloudflare Workers" template (deploy.md, step 3) has Workers R2 Storage Write.

## Check that it works
The daily backup check of `observability.md` does this each day and sends an email when the copy is missing. By hand:
- The day after the deploy: the bucket has `backups/<date>.sql`.
- Workers & Pages, gym-helper, Settings, Trigger Events, View events: the last 100 cron runs. A failed copy throws, so its run shows as failed there, and its error is in Workers Logs. A good run logs one line: `{"backup":{"key":...,"bytes":...,"rowCounts":{...}}}`.

## Restore
For a mistake of the last 7 days, D1 Time Travel is quicker: `npx wrangler d1 time-travel restore gym-helper --timestamp=<time>` puts the live database back as it was then. Time Travel also puts back the old epoch, so give the database a new one at once: `npx wrangler d1 execute gym-helper --remote --command "UPDATE server_meta SET value = lower(hex(randomblob(8))) WHERE key = 'epoch'"`. Then each device sends back what it has.

From a copy:
1. Download the file: R2, `gym-helper-backups`, the object, Download. Or `npx wrangler r2 object get gym-helper-backups/backups/<date>.sql --remote --file copy.sql`.
2. Load it into a new, empty database: `npx wrangler d1 create gym-helper-restore`, then `npx wrangler d1 execute gym-helper-restore --remote --file copy.sql`. The file holds the migrations table, so `npx wrangler d1 migrations apply` on it runs only the migrations that are newer than the copy.
3. Check it: `npx wrangler d1 execute gym-helper-restore --remote --command "SELECT COUNT(*) FROM sessions"`.
4. Put the new database's id in `wrangler.jsonc` (`database_id`), merge and deploy.

At its next sync, each device sees the new epoch. It sends all of its records again, and the server keeps the newer copy of each, so records that were made after the copy come back from the devices. Then the device downloads everything from the restored server. Nobody needs to log out. A record that was on no device (for example, made on a phone that was then lost) stays lost.

These steps were run on local copies (`--local`) on 2026-12-14: the restored database had the same rows, and `migrations apply` found nothing to run.
