# Deploy

The workflow `.github/workflows/deploy.yml` deploys each merge to `main`: tests, then the D1 migrations, then the Worker. It runs in the GitHub environment `production`, which waits for the owner's approval.

## One-time setup (the owner)
These steps need the owner's Cloudflare and GitHub accounts. Do them in this order.

1. **Cloudflare account** (Free plan). Note the account id (dashboard, Workers & Pages, right column).
2. **The database.** On the PC, in the repo: `npx wrangler login`, then `npx wrangler d1 create gym-helper`. Put the `database_id` that it prints in `wrangler.jsonc` (an id, not a secret) and commit it.
3. **An API token for GitHub.** Cloudflare dashboard, My Profile, API Tokens, Create Token, template "Edit Cloudflare Workers". Add the permission Account, D1, Edit. Limit it to this account. This token can deploy Workers and change D1 in this account and nothing else.
4. **The `production` environment on GitHub.** Repo Settings, Environments, New environment `production`:
   - Required reviewers: the owner. Deployment branches: `main` only.
   - Environment secrets: `CLOUDFLARE_API_TOKEN` (step 3) and `CLOUDFLARE_ACCOUNT_ID` (step 1). Environment secrets reach only the deploy job, and only after the approval.
5. **First deploy.** Run the Deploy workflow (Actions, Deploy, Run workflow) and approve it. The Worker is now at `https://gym-helper.<account subdomain>.workers.dev`. Until Access is on, the app files are reachable, and every API call answers 503 and reads no data.
6. **Cloudflare Access.** Workers & Pages, gym-helper, Settings, Domains & Routes, workers.dev: **Enable Cloudflare Access**. Then in Zero Trust, Access, Applications, that application:
   - Policy: Allow, Include, Emails: the owner's email and each invited person's email.
   - Note the **Application Audience (AUD) tag** and the team domain (`https://<team>.cloudflareaccess.com`).
7. **Tell the Worker about Access.** Put the team domain in `ACCESS_TEAM_DOMAIN` and the AUD tag in `ACCESS_AUD` in `wrangler.jsonc` (configuration, not secrets), commit, merge, and approve the deploy.

## Check that it works
- The deploy job's log shows "Migrations applied" (or "No migrations to apply") and the deployed URL.
- In a private browser window, the Worker URL opens the Access login. After the login, `/api/me` shows your email.
- Without a login, `curl -i <Worker URL>/api/me` gets a redirect to the Access login, not JSON.

## Not in this step
- **Preview versions for each pull request.** A preview binds D1 by `database_id`, so with the id of `wrangler.jsonc` it would read and write the rows of the real database (Cloudflare docs, Worker Previews, "Resources"). A preview needs its own D1 database and its own migrations first (owner's decision).
