# Other security issues for later

Ordered by when they start to matter.

## Now (one user)
- **XSS.** Routine and exercise names are user text. The mockup builds screens with `innerHTML` and an escape function; one missed escape runs code. The real app builds elements with `textContent`, and the Worker sends a strict Content Security Policy (no inline scripts). Trusted Types can make the browser refuse raw `innerHTML` (OWASP, Chrome docs).
- **Requests from other sites (CSRF).** The login is a cookie, so another site could try to send `POST /api/changes`. The API accepts only JSON with a custom header and checks `Origin`.
- **Input checks.** The Worker checks every record against a schema, caps the request size, and refuses an `updatedAt` more than 1 day in the future.
- **Logs.** No personal data in logs: ids and counts only.

## With other users
- **Login.** Cloudflare Access is free for up to 50 users, but it is made for invited users, not open sign-up. For a public app: a login that runs in the Worker (for example Better Auth, with passkeys or Google), or a managed service. Only the "verified user id" function changes; the storage and the tests stay.
- **Abuse and cost.** The free limits are shared by all users: 100,000 Worker requests per day, and storage limits. One user, or a script, can use them up for everyone. Defenses: a rate limit per user (Workers Rate Limiting binding; it is per location, so it is a loose filter), size caps per request and per user, and the Workers Paid plan (about 5 USD per month) before a public launch.
- **Shared phones.** The device copy in IndexedDB is not encrypted. **Cerrar sesión** must delete the device copy too, after a warning if changes are not synced yet.
- **Account deletion and export.** Users can download their data (Exportar JSON) and delete their account. Deleting a user's Durable Object removes the data; backups keep it for the backup window (D1 Time Travel: 7 days on Free, 30 on Paid). The privacy notice says so.

## Law (not legal advice)
For users in Argentina (the UI is Rioplatense Spanish), Ley 25.326 applies.
- A database for the owner's personal use only is exempt from registration. A public app with other users is not: it may need registration in the Registro Nacional de Bases de Datos, a privacy notice, and a way to answer access, correction and deletion requests (AAIP guides).
- Health data is sensitive data (art. 8). Workout logs are close to it, and body weight or injury notes would be. Keep the data to what the app needs, and get legal advice before a public launch. Users in the EU would add the GDPR.

## Encryption
- Cloudflare encrypts D1 and Durable Object storage at rest (AES-256-GCM), with Cloudflare's keys. That protects against stolen disks, not against the account owner or Cloudflare.
- End-to-end encryption would hide the data from the operator too. It is a large change (no server-side features, no recovery of a lost key), so it is an option for later, not part of this plan.
