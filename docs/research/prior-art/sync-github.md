# Prior art: sync with GitHub as the data store

Started 2026-12-11. Rating: ★★★ = direct prior art to copy from, ★★ = useful pattern, ★ = weak or only for context.
Stars and last push are from the GitHub API on 2026-12-11.

## Search method
- `gh search repos` on: "github as database", topic:github-database, topic:git-database, "github db" (TS/JS), "gist database", PWA + GitHub backend.
- Result: many tiny repos (0 to 20 stars). The mature prior art is in Git-based CMSs, browser editors and note apps, not in "GitHub DB" libraries.

## Candidate list (first pass)
| Stars | Repo | Last push | What it is |
|---|---|---|---|
| 26258 | DuarteSantos8/openGym | 2026-12-11 | gym tracker (seen in the earlier research) |
| 23118 | benweet/stackedit | 2023-07-04 | in-browser Markdown editor, syncs to GitHub/Drive/Dropbox |
| 19517 | decaporg/decap-cms | 2026-12-06 | Git-based CMS, commits from the browser |
| 12401 | Vinzent03/obsidian-git | 2026-12-10 | Obsidian plugin, auto commit and sync, mobile via isomorphic-git |
| 8722 | TiddlyWiki/TiddlyWiki5 | 2026-12-10 | single-file wiki with a GitHub "saver" |
| 8411 | isomorphic-git/isomorphic-git | 2026-12-09 | git in JS for the browser |
| 4773 | prose/prose | 2024-02-21 | GitHub content editor |
| 4380 | hunvreus/pagescms | 2026-12-10 | Git CMS |
| 4259 | GitJournal/GitJournal | 2026-05-26 | mobile notes app on git |
| 3169 | sveltia/sveltia-cms | 2026-12-10 | Git CMS, successor of Decap |
| 2559 | Thinkmill/keystatic | 2026-12-07 | Git CMS, JSON/YAML files |
| 376 | gitrows/gitrows | 2026-08-07 | "git as a database" JS module |
| 218 | usmakestwo/githubDB | 2022-12-07 | Mongo-like API on GitHub, Node |
| 109 | TimMikeladze/gist-database | 2023-06-03 | key/value store on gists |
| 9 | kirillgroshkov/github-db | 2024-01-02 | branch as a database |
| 0 | satyaupendra/bheem-tracker | 2026-05-18 | iOS PWA, GitHub as database (personal tracker) |
| 0 | Catylist0/github-db-app | 2026-07-02 | Vite + TS app, Contents API as DB |
| 0 | unboundedraj/Cortex | 2026-11-18 | personal notes app on GitHub |

## Per-source notes

### gitrows/gitrows ★★
https://github.com/gitrows/gitrows (376 stars, last push 2026-08-07)
- JS module for node and browser: CRUD on .json/.csv files in GitHub or GitLab repos, through the Contents API.
- Write = read the file (get its sha), change the array in memory, PUT the whole file with that sha (`gitrows.js` push(), lines 59-100).
- If GitHub refuses the PUT (409 because the sha is old), it only rejects with the status. No retry, no merge.
- Online only: no local cache, no offline queue.
- Auth: Basic user:token. Commit author is fixed per instance.
- Lesson: the sha check is the standard guard, but a library like this leaves conflict handling and offline to the app. Too thin to replace our sync code; not worth a dependency.

### benweet/stackedit ★★★ (old, but the closest design to ours)
https://github.com/benweet/stackedit (23118 stars, last push 2023-07-04, so not maintained)
- In-browser Markdown editor. Data lives in the browser (IndexedDB); GitHub, Gist, Drive and Dropbox are only sync targets. Same local-first idea as our plan.
- Change detection: one call for the branch's last commit, one call for the full tree with `?recursive=1`; the tree gives the blob sha of each file, so the app downloads only files whose sha changed (`src/services/providers/helpers/githubHelper.js` lines 127-140).
- Write: Contents API PUT with the file's sha (lines 165-185); delete with sha too.
- Merge: three-way. It keeps a copy of the "last merged" version of each file (by content hash) and merges server + client against that base with diff-match-patch (`src/services/syncSvc.js` lines 389-416, `diffUtils.js`). If the server hash is already known, no merge is needed.
- Only one browser tab syncs at a time: a "lastSyncActivity" timestamp in localStorage works as a lock (`syncSvc.js` lines 34-80).
- Login: GitHub OAuth through its own small server, because the code-for-token exchange needs the client secret (`server/github.js`). A pasted personal token avoids that server.
- Lessons for us: (1) tree sha listing to skip unchanged files, (2) keep a base copy for a 3-way merge, (3) tab lock. For JSON records, a per-record merge is simpler than a text diff, but the base copy idea also gives correct deletes.

### sveltia/sveltia-cms ★★★ (best maintained code for the GitHub write path)
https://github.com/sveltia/sveltia-cms (3169 stars, last push 2026-12-10)
- Git-based CMS that runs fully in the browser and reads/writes a GitHub repo with the user's token.
- **Atomic multi-file commit**: GraphQL `createCommitOnBranch` with `expectedHeadOid` (`src/lib/services/backends/git/github/commits.js` lines 203-265). All file adds and deletes land in ONE commit, and GitHub refuses it (`STALE_DATA` error) if the branch moved since `expectedHeadOid`. This is a branch-level version check, better than one Contents API PUT per file.
- Safe retry: a resent commit that already landed is refused (head moved), so a retry cannot double-write (comment at line 261). After an unclear failure it looks for the commit that may have landed (`findLandedCommit`).
- GitHub can report a stale head while the branch still seems to point at it (replication lag); Sveltia re-checks up to 3 times, 1 s apart (lines 271-290, 369-380).
- Large payloads are split; first mutation max 2 MB, limit 16 MB Base64 per mutation (lines 130-155). Our data is far below this.
- File list: Git Trees API, `?recursive=1`, falls back to per-subtree listing if `truncated` (`files.js` lines 46-120). File text is read via GraphQL `object(oid:) { ... on Blob { text } }`, many files in one query.
- **Token setup link**: opens `https://github.com/settings/personal-access-tokens/new?name=...&contents=write` so the fine-grained token form is pre-filled (`auth.js`; GitHub changelog 2025-08-26 "template URLs for fine-grained PATs").
- Lessons for us: use `createCommitOnBranch` + `expectedHeadOid` for push; use the PAT template link in our setup screen; handle "commit landed but response lost".

### TiddlyWiki/TiddlyWiki5 GitHub saver ★★ (simple, shows two traps)
https://github.com/TiddlyWiki/TiddlyWiki5/blob/master/core/modules/savers/github.js (8722 stars, last push 2026-12-10)
- The whole wiki is one HTML file. Save = GET the folder listing to find the file's current sha, then PUT the new file with that sha. Basic auth with username + token.
- Trap 1: it reads the sha right before the PUT, so the sha check never protects anything. Whole-file last-writer-wins: a save from device B silently drops what device A saved. Fine for one editor, wrong for two devices that both have unsynced edits.
- Trap 2 (handled): it sends `If-None-Match: ""` on the GET. Reason: GitHub API answers carry `Cache-Control: public/private, max-age=60`, so a browser can serve a 60 s old answer with an old sha and the next PUT fails with 409.
- Test 2026-12-11: `curl -sI https://api.github.com/repos/gitrows/gitrows/contents/README.md` gave `cache-control: public, max-age=60`, `access-control-allow-origin: *`, and an ETag. So: the browser may call the API (CORS is open), and our sync must bypass the HTTP cache (`fetch(..., {cache: "no-store"})` or a conditional request).

### Personal gym PWAs with GitHub sync ★★★
Details in `apps.md`. Patterns worth taking:
- grabowskit/workout-tracker: append-only JSONL log files, one per device per month, so log writes never conflict; Trees API + blob sha to pull only changed files; `navigator.locks` for one syncing tab; error text per HTTP status; token end date from the `github-authentication-token-expiration` header; `cache: 'no-store'`; e2e test against a fake GitHub API.
- Arnas-dev/gym-tracker: one JSON file, plan carries `updatedAt`; "Test connection" button.
- jka347/lift: private Gist instead of a repo (token reaches all gists: wider than a one-repo token).
- Shiplusheba/ironlog: classic `repo` token (reaches all repos: avoid).
