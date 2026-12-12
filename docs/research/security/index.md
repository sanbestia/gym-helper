# Security research (2026-12-12)

The owner's goals: the repo will be public one day; other people can have private accounts; no user can reach another user's data. Question: can users and infrastructure be secure with a public repo?

**Short answer: yes.** No security in this design depends on secret code. The conditions: nothing secret or personal is ever committed, CI cannot be abused by strangers, and the storage keeps users apart by design, not by a filter that a bug can forget.

| File | Subject |
|---|---|
| `isolation.md` | How users stay apart: verified identity, and one database per user (recommended) vs one shared database |
| `public-repo.md` | What a public repo changes: secrets, personal data, git history, CI hardening, and the personal details in the folder today |
| `threats.md` | Other issues for later: XSS, CSRF, abuse and cost, shared phones, account deletion, law, encryption |
| `sources.md` | Every source with its verdict |

## Recommendations that change the design
1. **One Durable Object per user** (each with its own SQLite) instead of one shared D1 database. Not taken for this repo; see the owner's decision below.
2. **The deploy job needs the owner's approval** in a GitHub `production` environment. Taken: the repo is public from the start, so required reviewers are free. See `docs/design/stack.md`.
3. **Personal data:** the owner's training plan is private (owner, 2026-12-12). It stays in git-ignored files; without them the mockup opens empty.

## Owner's decision (2026-12-12)
This repo stays **small scale, for invited people only**. A larger, public version would be a **new private repo** with the security changes, not a branch of this one. For this repo:
- **Storage stays one shared D1 database.** Cloudflare Access lets only invited people (an email allow-list, up to 50 on the free plan) reach the Worker at all. Inside, the user id comes only from the verified token, one data-access module adds `user_id` to every query, and CI tests that user A cannot read user B.
- One Durable Object per user (`isolation.md`, option B), a public sign-up, rate limits and the legal steps in `threats.md` are for the larger version.
- The rules of `public-repo.md` (nothing secret or personal in git, CI hardening) apply here: the repo is public from the start.
