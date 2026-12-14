# Backup

Once a day the Worker copies the whole database into a private R2 bucket, as one SQL file that loads into an empty D1 database. Code: `src/backup.js`, started by the cron trigger in `wrangler.jsonc`.

## What runs
- **When:** every day at 06:00 UTC (03:00 in Buenos Aires), by the Worker's cron trigger. Cron times are UTC.
- **What:** every table with all its rows, for all users: the tables of `migrations/` and `d1_migrations`, which records the migrations that have run. D1's own tables (`_cf_*`) and SQLite's (`sqlite_*`) are left out. The file has the `CREATE TABLE` statements, then one `INSERT` for each row, then the indexes. The one row it does not copy is the database's `epoch` (`server_meta`): the file makes a new random one when it is loaded, so every device sees that the server is a restored copy (`sync.md`, "A restored server").
- **Where:** the bucket `gym-helper-backups`, as `backups/YYYY-MM-DD.sql` (the UTC day of the run). A second run on the same day replaces that day's file. Each file carries its row counts in its custom metadata (`rows`).
- **How long:** 90 days, by an R2 lifecycle rule (setup, step 3; owner's decision, 2026-12-14). Without the rule, files stay until someone deletes them. A deleted account stays in the copies for as long as the copies are kept.
- **Who can read it:** only the owner's Cloudflare account. The bucket has no public access and no custom domain, and the app has no route to it.

This is the one code besides `src/store.js` that reads the database, and the only code that reads the rows of every user. It runs only from the cron trigger, never from a request, and writes only to the bucket.

### Why this way
The Worker reads the tables through its D1 binding, so the backup needs no API token: no secret can leak. Two other ways were weighed:
- Cloudflare's D1 export API (`POST /accounts/{id}/d1/database/{id}/export`) builds the file on D1's side, but it needs an API token with D1 Edit stored as a Worker secret.
- A GitHub Action with `wrangler d1 export` needs that token plus R2 keys in GitHub.

D1 Time Travel is not a copy: it can only restore the live database in place, to a point in the last 7 days (Free plan).

### Limit
On Workers Free a cron run gets 10 ms of CPU. Waiting on D1 and R2 is not counted (Workers limits page). Building the SQL text is: a 3 MB copy (3,000 sessions of 1.5 KB) took about 8 ms on a desktop CPU, 300 sessions under 1 ms (2026-12-14). Past 1.5 MB the run logs a warning. When the copies get near that size, move to the D1 export API above, or to the Workers Paid plan.

## Setup (the owner, once, before the merge)
The deploy fails while the bucket does not exist.

1. **R2.** Cloudflare dashboard, Storage & databases, R2, Overview: complete the checkout to add R2 to the account. The free tier covers this use: 10 GB-month of storage, 1 million writes and 10 million reads a month (R2 pricing page). One copy a day is 30 writes a month.
2. **The bucket.** R2, Create bucket: name `gym-helper-backups`, location Automatic, default storage class **Standard** (the free tier covers only Standard). Leave public access off.
3. **Keep 90 days.** The bucket, Settings, Object lifecycle rules, Add rule: prefix `backups/`, delete objects 90 days after they are uploaded.
4. **The deploy token** needs no change: the "Edit Cloudflare Workers" template (deploy.md, step 3) has Workers R2 Storage Write.

## Check that it works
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
