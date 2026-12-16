# Observability

How we see that the app works when nobody watches: one log line for each API request, and the error reports of the app on each device. Everything stays in Workers Logs, on its free tier.

## Workers Logs
`wrangler.jsonc` has `observability.enabled`, so Workers Logs keeps a record of each request to the Worker (path, status, CPU and wall time, outcome) and every line that the code logs. Records stay 7 days. The free plan takes 0.5 GB a day; past that, Cloudflare stops taking new lines until 00:00 UTC, with no charge. Read them in the dashboard: Workers & Pages, gym-helper, Observability.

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
