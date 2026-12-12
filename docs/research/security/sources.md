# Sources: security for a public repo and many users

Verdict: ★★★ official or primary, ★★ good secondary, ★ weak. Key points are in our own words.

## Isolation between users
- [Durable Objects free tier, 2025-04-07 (Cloudflare changelog)](https://developers.cloudflare.com/changelog/2025-04-07-durable-objects-free-tier): official changelog, ★★★. The Workers Free plan can create SQLite-backed Durable Objects. Cloudflare suggests one object per logical unit, such as one per user.
- [Durable Objects limits (Cloudflare docs)](https://developers.cloudflare.com/durable-objects/platform/limits): official docs, ★★★. No limit on the number of objects; Free plan: 5 GB of Durable Object storage per account. The per-object cap differs between pages (1 GB on Free vs 10 GB in a changelog): check before relying on it. Over a free limit, operations fail with an error.
- [SQLite in Durable Objects (Cloudflare blog)](https://blog.cloudflare.com/sqlite-in-durable-objects): official blog, ★★★. Each object has its own private SQLite database; only code that addresses that object by its id can reach it.
- [How D1 scales to millions of databases (Cloudflare blog)](https://blog.cloudflare.com/d1-control-plane/): official blog, ★★. D1 is itself built on one SQLite Durable Object per database; per-user or per-tenant databases are a supported scale-out pattern.
- [Broken object level authorization (Palo Alto Networks)](https://www.paloaltonetworks.com/cyberpedia/broken-object-level-authentication-api1): vendor article, ★★. BOLA is #1 in the OWASP API Security Top 10 (2023): the API checks that the caller may use the endpoint, but not that the object belongs to the caller.
- [OWASP API Security Top 10 (Wiz)](https://www.wiz.io/academy/api-security/owasp-api-security): vendor article, ★★. In multi-tenant systems one missing check exposes another tenant's records. Fixes: check ownership in the backend on every call, take the tenant id only from a trusted claim, and use storage-level isolation where possible.

## Public repo and CI
- [Securely using pull_request_target (GitHub docs)](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target): official docs, ★★★. Public repos block `pull_request_target` by default; use `pull_request` when secrets are not needed. Never check out and run fork code in a privileged workflow ("pwn request").
- [Secure use of GitHub Actions (GitHub docs)](https://docs.github.com/en/enterprise-cloud@latest/actions/reference/security/secure-use): official docs, ★★★. Pin third-party actions to a full commit SHA; give `GITHUB_TOKEN` the least permissions.
- [Safer pull_request_target defaults, 2026-06-18 (GitHub changelog)](https://github.blog/changelog/2026-06-18-safer-pull_request_target-defaults-for-github-actions-checkout): official changelog, ★★★. `actions/checkout` v7 refuses fork PR code in `pull_request_target` and `workflow_run` workflows.
- [The Pwn Request Reckoning (Wiz blog)](https://www.wiz.io/it-it/blog/github-actions-security-pwn-request-reckoning): vendor blog, ★★. SHA pinning to an old version can skip the new checkout protections; `refs/pull/N/merge` can change after a maintainer approves.

## Login for public users
- [Better Auth on Cloudflare Workers (Flavio Copes)](https://flaviocopes.com/better-auth-astro-cloudflare/): tutorial, ★★. Better Auth runs on Workers with D1, with social login and passkeys. Versions differ on the D1 setup; check the official docs before use.
- [better-auth-cloudflare on npm (Socket)](https://socket.dev/npm/package/better-auth-cloudflare): package page, ★. A community wrapper for D1; maintenance and license not checked.
- [Validate JWTs (Cloudflare Access docs)](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/): official docs, ★★★. The Worker must verify the `cf-access-jwt-assertion` header itself (not the cookie): signature with the team's `/cdn-cgi/access/certs` keys (`jose` `createRemoteJWKSet`), `issuer` = team domain, `audience` = the app's AUD tag.

## Secrets in a public repo
- [Push protection free for public repos (GitHub blog)](https://github.blog/news-insights/product-news/push-protection-is-generally-available-and-free-for-all-public-repositories/): official blog, ★★★. Secret scanning push protection is free for public repos and on by default since 2024; a user can still bypass it.
- [About push protection (GitHub docs)](https://docs.github.com/en/code-security/concepts/secret-security/about-push-protection): official docs, ★★★. It blocks known secret formats at push time. It does not know personal data or custom formats.
- [Keeping secrets out of public repositories (GitHub blog)](https://github.blog/news-insights/product-news/keeping-secrets-out-of-public-repositories/): official blog, ★★. A secret removed in a later commit is still in the history; remove it from the history and rotate it.

## Abuse and limits
- [Rate Limiting binding (Cloudflare Workers docs)](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/): official docs, ★★★. A limiter per key (for example the user id), period 10 or 60 s, counted per Cloudflare location, so it is a loose filter, not an exact quota.
- [Rate Limiting in Workers GA, 2025-09-19 (Cloudflare changelog)](https://developers.cloudflare.com/changelog/2025-09-19-ratelimit-workers-ga/): official changelog, ★★★. Generally available.
- [Workers limits (Cloudflare docs)](https://developers.cloudflare.com/workers/platform/limits): official docs, ★★★. Workers Free: 100,000 requests per day, 10 ms CPU per request. One abusive user can use up the shared daily limit for everyone.

## Law (Argentina; the UI is Rioplatense Spanish)
- [Ley 25.326 (texto)](https://www.argentina.gob.ar/normativa/nacional/norma-64790/texto): law, ★★★. Personal-data law. Art. 8: health data is sensitive data. Databases meant to give information to others must be registered; files for exclusively personal use are exempt.
- [Obligaciones de los responsables de bases de datos (AAIP)](https://www.argentina.gob.ar/node/53779): official guide, ★★★. The controller must keep the data secure and confidential, delete it when it is no longer needed, and answer access requests; unregistered databases that must be registered are unlawful.
- [Derechos del titular (AAIP)](https://www.argentina.gob.ar/aaip/datospersonales/derechos): official guide, ★★★. Users can ask for access, correction and deletion; complaints go to the AAIP or court (habeas data).
- [Removing sensitive data from a repository (GitHub docs)](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository): official docs, ★★★. Rewrite with `git filter-repo --sensitive-data-removal`, force-push; clones, forks and cached PR views keep the old data, so rotating credentials is the main fix. Prevention is far cheaper than removal.

## The app in the browser
- [Web Frontend Security Cheat Sheet (OWASP)](https://cheatsheetseries.owasp.org/cheatsheets/Web_Frontend_Security_Cheat_Sheet.html): official cheat sheet, ★★★. Never put untrusted data in `innerHTML`; use `textContent` or build elements.
- [Cross Site Scripting Prevention Cheat Sheet (OWASP)](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html): official cheat sheet, ★★★. Output encoding by context; a Content Security Policy is a second layer.
- [Trusted Types (Chrome docs)](https://developer.chrome.com/docs/modern-web-guidance/guides/security/trusted-types): official docs, ★★. A CSP setting that makes the browser refuse raw strings in `innerHTML`; roll out in report-only mode first.

## Data at rest and backups
- [D1 data security (Cloudflare docs)](https://developers.cloudflare.com/d1/platform/data-security): official docs, ★★★. All D1 data is encrypted at rest with AES-256-GCM; Cloudflare holds the keys.
- [D1 Time Travel (Cloudflare docs)](https://developers.cloudflare.com/d1/reference/time-travel/): official docs, ★★★. Always on; restore to any minute of the last 7 days (Free) or 30 days (Paid). A restore overwrites the whole database. Deleted rows stay recoverable inside that window: a privacy notice must say so.
- [Deployments and environments (GitHub docs)](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments): official docs, ★★★. Required reviewers for environments: public repos on every plan; private repos need a paid plan (Enterprise for protection rules, by a community report). A `workflow_dispatch` deploy is the free manual gate for a private repo.
