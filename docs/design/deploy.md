# Deploy

The workflow `.github/workflows/deploy.yml` deploys each merge to `main`: tests, then the D1 migrations, then the Worker. It runs in the GitHub environment `production`, which waits for the owner's approval.

## One-time setup (the owner)
These steps need the owner's Cloudflare and GitHub accounts. Do them in this order.

1. **Cloudflare account** (Free plan). Note the account id (dashboard, Workers & Pages, right column).
2. **The database.** On the PC, in the repo: `npx wrangler login --scopes account:read user:read workers:write workers_scripts:write workers_tail:read d1:write` (the plain login also asks for billing, email and other rights that this setup does not use), then `npx wrangler d1 create gym-helper`. Put the `database_id` that it prints in `wrangler.jsonc` (an id, not a secret) and commit it.
3. **An API token for GitHub.** Cloudflare dashboard, My Profile, API Tokens, Create Token, template "Edit Cloudflare Workers". Add the permission D1, Edit. Account Resources: this account. Zone Resources: all zones from this account (the template's Workers Routes permission asks for a zone; with no domain it grants nothing). This token can deploy Workers and change D1 in this account and nothing else.
4. **The `production` environment on GitHub.** Repo Settings, Environments, New environment `production`:
   - Required reviewers: the owner. Deployment branches: `main` only.
   - Environment secrets: `CLOUDFLARE_API_TOKEN` (step 3) and `CLOUDFLARE_ACCOUNT_ID` (step 1). Environment secrets reach only the deploy job, and only after the approval.
5. **First deploy.** Run the Deploy workflow (Actions, Deploy, Run workflow) and approve it. The Worker is now at `https://gym-helper.<account subdomain>.workers.dev`. Until Access is on, the app files are reachable, and every API call answers 503 and reads no data.
6. **Cloudflare Access.** Workers & Pages, gym-helper, the **Access** tab:
   - The first time, the tab asks to set up Zero Trust: a team name (the login address becomes `https://<team>.cloudflareaccess.com`) and the Free plan.
   - Protect this Worker behind Access, **All traffic**. "Previews only" leaves the live app public.
   - The form offers only the policies "Cloudflare account" and "Email domain". Pick "Cloudflare account" for now: step 8 replaces it. Never "Email domain" with a public mail domain such as `gmail.com`: it lets in every user of that domain.
   - The team domain and the **Application Audience (AUD) tag** are in the login redirect: `curl -s -o /dev/null -w '%{redirect_url}' <Worker URL>/api/me` gives `https://<team>.cloudflareaccess.com/cdn-cgi/access/login/<host>?kid=<AUD tag>&...`.
7. **Tell the Worker about Access.** Put the team domain in `ACCESS_TEAM_DOMAIN` and the AUD tag in `ACCESS_AUD` in `wrangler.jsonc` (configuration, not secrets), commit, merge, and approve the deploy.
8. **The login.** With the policy of step 6, Access asks for a Cloudflare dashboard login, and every user would need a Cloudflare account. Replace it with Sign in with Google and an emailed code, for an allow-list of exact emails:
   - **Google Cloud** (console.cloud.google.com): a new project; APIs & Services, Credentials, Configure Consent Screen: an app name, a support email, Audience **External**. Then Create OAuth client, type Web application, with the JavaScript origin `https://<team>.cloudflareaccess.com` and the redirect URI `https://<team>.cloudflareaccess.com/cdn-cgi/access/callback`. Keep the client ID and secret.
   - **Leave the Google app in Testing.** A login that asks only for name, email and profile is an exception: users need not be on the test-user list, see no warning, and their consent does not expire after 7 days (Google Cloud help, "Manage App Audience"). "Publish app" needs a public homepage and privacy policy on a domain verified in Search Console, which a `workers.dev` app behind a login does not have.
   - **Zero Trust, Integrations, Identity providers:** Add new identity provider, Google (the client ID goes in **App ID**, the secret in **Client Secret**), then **Test**: it shows the name and email that Access gets. Add **One-time PIN** too, as the backup: new Zero Trust organizations do not have it.
   - **Zero Trust, Access controls, Policies:** a policy `Invited people`: Allow, Include **Emails** with each invited email, Session duration **1 month**. Never Include "Login Methods" with One-time PIN: anyone can get a code for their own email.
   - **Access controls, Applications**, the Worker's application, Edit: add `Invited people`, then remove the "Cloudflare account" policy; login methods Google and One-time PIN. Never delete this application: a new one gets a new AUD tag, and the API rejects every login until step 7 is done again.
   - To invite someone later, add their email to `Invited people`.

The page asks for the manifest with the login cookie (`crossorigin="use-credentials"` in `public/index.html`). Without it, Access answers the manifest request with its login page, and the phone cannot install the app.

Before the merge that adds the backup, set up its R2 bucket: `backup.md`, Setup.

## Check that it works
- The deploy job's log shows "Migrations applied" (or "No migrations to apply") and the deployed URL.
- In a private browser window, the Worker URL opens the Access login. After the login, `/api/me` shows your email.
- Without a login, `curl -i <Worker URL>/api/me` gets a redirect to the Access login, not JSON.

## Not in this step
- **Preview versions for each pull request.** A preview binds D1 by `database_id`, so with the id of `wrangler.jsonc` it would read and write the rows of the real database (Cloudflare docs, Worker Previews, "Resources"). A preview needs its own D1 database and its own migrations first (owner's decision).
