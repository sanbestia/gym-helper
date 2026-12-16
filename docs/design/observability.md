# Observability

How we see that the app works when nobody watches: one log line for each API request. Everything stays in Workers Logs, on its free tier.

## Workers Logs
`wrangler.jsonc` has `observability.enabled`, so Workers Logs keeps a record of each request to the Worker (path, status, CPU and wall time, outcome) and every line that the code logs. Records stay 7 days. The free plan takes 0.5 GB a day; past that, Cloudflare stops taking new lines until 00:00 UTC, with no charge. Read them in the dashboard: Workers & Pages, gym-helper, Observability.

## One line for each API request
`src/request-log.js`, written by `handleApi` in `src/api.js`, also when the request fails:

```json
{"api":{"method":"POST","path":"/api/changes","user":"<access sub>","push":{"received":3,"written":2,"rev":54},"status":200}}
```

- A pull adds `pull: { since, records, rev }`; a push adds `push: { received, written, rev }`. A refused request adds `error`, the code of its answer; an uncaught error adds `exception`.
- It holds counts, never the content of a record: the records are personal data.
- Level: `log` for an answer below 400 and for an expired login (401, which is normal); `warn` for any other 4xx; `error` for a 5xx. Filter by level to see only what needs a person.
