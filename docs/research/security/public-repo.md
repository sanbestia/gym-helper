# A public repo

Question (owner, 2026-12-12): can the users and the infrastructure be secure while the repo is public?

**Yes, if no security depends on the code being secret.** The security of this design comes from things that are never in the repo: the signing keys of Cloudflare Access, the Cloudflare API token, the owner's accounts, and each user's data. Knowing the code does not give an attacker any of them. Many open-source apps work this way.

What a public repo does add: attackers can read the code to find bugs, and anything ever committed, also in the git history, becomes public. The rules below handle both.

## 1. Nothing secret or personal in git, from the first commit
- Everything committed is public at once, history included. Removing it later needs a history rewrite, and clones, forks and GitHub's cached views can keep it (GitHub docs). So prevention is the plan, not cleanup.
- Secrets live only in secret stores: Worker secrets (`wrangler secret`) and GitHub Actions secrets. The Access team domain and AUD tag are configuration, not secrets.
- Personal data never goes in git: no history, no weights, no sheet, no screenshots with real data. Git ignores `private/`, `*.local.*`, `*.xlsx` and `.playwright-mcp/`.
- **Two scans:** GitHub push protection (free and on by default for public repos) blocks known secret formats. It does not know personal data, so CI also runs a secret scanner (for example gitleaks) and a check that no personal file is tracked.
- **Before each push:** scan the files to commit for secrets and personal data. If anything personal ever reaches GitHub, rotate any secret and rewrite the history (GitHub docs), knowing that clones may keep it.

### Personal data in this repo (2026-12-12)
The owner decided: the repo is public from the start, the training plan is private, and the exercise list goes in only after it is expanded. So these stay out of git:
- `private/`: the mockup data builder, which holds the plan, and copies of the owner's sheet and map page;
- `docs/design/mockup/data.local.js` (plan, catalog, muscle map) and `docs/design/mockup/history.local.js` (history);
- `docs/design/exercise-map.local.md` and `docs/research/muscle-coverage.local.md` (sheet names and plan changes).

The public docs use neutral examples ("Rutina A", 40 kg). Without the local files, the mockup opens empty with a note.

## 2. CI that a stranger cannot abuse
- Pull requests from forks run with `pull_request`, which gets no secrets. Never `pull_request_target` with fork code (the "pwn request" pattern; GitHub blocks it by default on public repos).
- Every third-party action is pinned to a full commit SHA of a patched version; `GITHUB_TOKEN` gets read-only permissions unless a job needs more.
- The deploy job runs only on `main`, in a GitHub environment `production` that needs the owner's approval. This makes "a merge is a deploy, ask first" a setting, not only a habit.
- The Cloudflare API token can only deploy this Worker and its storage, nothing else in the account.
- Few dependencies, all updated by Dependabot. The phone gets only our code, `idb`, `uPlot` and nothing from npm at run time.

## 3. Bugs found by reading the code
- Assume attackers read the code. The defenses in `isolation.md` and `threats.md` must hold even then.
- A `SECURITY.md` says how to report a problem privately (GitHub private vulnerability reports).
