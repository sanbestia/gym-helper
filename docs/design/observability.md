# Observability

How we see that the app works when nobody watches: one log line for each API request, the error reports of the app on each device, and a daily check of the backup. Everything stays in Workers Logs and GitHub, on their free tiers.

## Workers Logs
`wrangler.jsonc` has `observability.enabled`, so Workers Logs keeps a record of each request to the Worker (path, status, CPU and wall time, outcome) and every line that the code logs. Records stay 7 days. The free plan takes 0.5 GB a day; past that, Cloudflare stops taking new lines until 00:00 UTC, with no charge. Read them in the dashboard: Workers & Pages, gym-helper, Observability.

The 20-second sync of Nueva sesión (`sync.md`) is the largest source: two requests a sync, so about 360 requests an hour for each device with that screen open. If each request takes about 1 KB of log (an estimate, not measured), 10 hours a day on screen is about 4 MB a day, under 1% of the free 0.5 GB, and far below the 100,000 free requests a day.

## One line for each API request
`src/request-log.js`, written by `handleApi` in `src/api.js`, also when the request fails:

```json
{"api":{"method":"POST","path":"/api/changes","user":"<access sub>","push":{"received":3,"written":2,"rev":54},"status":200}}
```

- A pull adds `pull: { since, records, rev }`; a push adds `push: { received, written, rev }`; an error report adds `clientErrors`. A refused request adds `error`, the code of its answer; an uncaught error adds `exception`.
- It holds counts, never the content of a record: the records are personal data.
- Level: `log` for an answer below 400 and for an expired login (401, which is normal); `warn` for any other 4xx; `error` for a 5xx. Filter by level to see only what needs a person.

## Error reports of the app
`public/js/error-report.js`. The app works offline, so most of its failures happen on the device, where nobody sees them.

- **What is reported:** an error that no code caught (`window` error and unhandled promise rejection), and a sync that failed with an error that is not a known sync state. A known state (offline, an expired login, an HTTP status) is not reported: the Worker's own line already shows an HTTP error.
- **What a report holds:** the message (300 characters), the stack (2,000 characters: the app's file names and lines), where it was caught, the time, the screen (`#nueva`) and a count. Never a record.
- **The queue:** each report waits in the device store (`meta`, key `errors`), so an error that happens offline, at the gym, still arrives. The same message, caught in the same place and thrown at the same line, only counts up. The queue keeps the newest 20.
- **Sending:** after each good sync, `POST /api/errors`. The Worker writes one `error` line for each report, with the user id: `{"clientError":{"user":...,"message":...,"stack":...,"where":...,"at":...,"page":...,"count":...}}`. A report that fails to go stays in the queue for the next sync, and never turns a good sync into a failed one.
- **Limits:** at most 20 reports in one call and 64 KB of body; each field is cut to its length.

## Daily backup check
`.github/workflows/backup-check.yml`. The backup itself (`backup.md`) runs inside the Worker, and a failed run only shows in Trigger Events and Workers Logs, where nobody looks. So each day at 07:30 UTC, 90 minutes after the backup, a GitHub Actions job asks the R2 API for today's file, `backups/<UTC date>.sql`, by name and size only. It never reads the content. The job fails when the file is missing or under 100 KB (the copy was about 600 KB on 2026-12-15). GitHub sends an email for a failed scheduled run to the person who last changed its schedule, the owner.

- Cost: one list call a day, a Class A operation; it is in the budget table of `backup.md`.
- Its token can only read R2, so it is a repo secret, and the job needs no approval. The deploy token stays in the `production` environment, behind the owner's approval.
- GitHub turns off scheduled workflows in a public repo after 60 days with no activity in it. Its email says so; one click turns the job on again.

### Setup (the owner, once)
1. **A token.** Cloudflare dashboard, R2, Manage API tokens, create a token with the permission **Admin Read only**. Copy its **Token value**; the job does not use the Access Key ID and Secret Access Key. A token with **Object Read only** gets 403 from this list call (2026-12-16): it works only with R2's S3 interface.
2. **Two repo secrets.** GitHub, the repo, Settings, Secrets and variables, Actions, **Repository secrets** (not the `production` environment): `R2_READ_TOKEN` with the token, `R2_ACCOUNT_ID` with the account id (Cloudflare dashboard, the account's home page, Account ID). Or in a terminal, `gh secret set R2_READ_TOKEN` and `gh secret set R2_ACCOUNT_ID`, which ask for the value.
3. **A first run.** GitHub, Actions, Backup check, Run workflow. It passes when today's copy is in R2.

Until the secrets are set, each run fails with a note that names them.
