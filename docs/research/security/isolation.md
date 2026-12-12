# Isolation between users

Goal (owner, 2026-12-12): other people can have private accounts with their own routines, and no user can reach the data of another user.

## The risk
The most common API flaw is **broken object level authorization (BOLA)**, number 1 in the OWASP API Security Top 10 (2023). The API checks that the caller is logged in, but not that the record belongs to the caller. In a shared table, one query without `WHERE user_id = ?` exposes every user. Sources: Palo Alto Networks, Wiz (see `sources.md`).

## Two layers

### 1. Identity only from a verified token
- The user id comes only from the login token, after the Worker checks its signature, issuer and audience (Cloudflare's own example uses `jose`). Never from the URL, the body or a header that the browser sets.
- With Cloudflare Access, the token is in `cf-access-jwt-assertion`. The Worker checks it on every call, also when Access is on: a wrong Access policy must not open the data.

### 2. Storage that cannot mix users
| Option | How it isolates | Weak point | Free plan |
|---|---|---|---|
| **A. One shared D1 database** (current design) | Every query has `WHERE user_id = ?` | One forgotten filter exposes everyone. Tests and code review are the only guard | 5 GB, daily read/write limits shared by all users |
| **B. One Durable Object per user, each with its own SQLite** | The Worker opens the object named by the verified user id (`idFromName(userId)`). Code that serves user A has no handle to user B's database | The Worker code that picks the object is the one place to get right (a few lines, one test) | SQLite Durable Objects are on the Free plan; 5 GB in total for the account; no limit on the number of objects |
| C. One D1 database per user | Same as B, made with D1 | 10 databases per account on Free: not enough | No |

**Recommendation: B.** Cloudflare itself suggests one Durable Object per logical unit such as a user, and D1 is built on the same thing. With B, a missing filter cannot leak data, because no query can see another user's rows. The sync design does not change: each object keeps its own `rev` counter and the same tables (without `user_id`).

Costs of B: the data is spread over many small databases, so a look across all users (for example a count of users) needs extra code; Cloudflare's tools to browse the data are better for D1. Per-object size cap: the docs disagree (1 GB vs 10 GB); one user needs a few MB.

## What isolation cannot stop
- **The operator.** The owner of the Cloudflare account can read every user's data. Only end-to-end encryption (the device encrypts before upload, the server never has the key) stops that, and it removes server features and account recovery. Not proposed now; a privacy notice must say who can read the data.
- **A stolen login.** Isolation protects users from each other, not from someone who logs in as them. Passkeys or Google login lower that risk.

## Tests that keep it true
- A request with no token or a bad token gets 401 and touches no storage.
- User A writes, user B pulls: B gets nothing of A's.
- The user id in the body or URL is ignored.
- These run in CI on every pull request, in the Workers runtime.
