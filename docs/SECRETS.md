# Secrets: what they are, where they live, who sets them

Secrets are never committed, never pasted into chat and never printed in logs.
Each one is set by you with a command that reads the value from a file or prompts for it.

## Status

| Secret | Where | Needed for | Status |
|---|---|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | GitHub repo secret | Signing app updates (v0.2.0+) | **To do** |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | GitHub repo secret | Same | **To do** |
| `CLOUDFLARE_API_TOKEN` | GitHub repo secret | CI deploys of the cloud Worker | Later (after `wrangler login` / account setup) |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub repo secret | Same | Later |
| `TOKEN_KEY_V1` | Worker secret (staging + prod) | Encrypting GGG tokens at rest | Later (when the cloud goes live on staging) |
| `SESSION_PEPPER` | Worker secret (staging + prod) | Hashing session/device tokens | Later |
| `GITHUB_TOKEN` | Worker secret (staging + prod) | Higher GitHub API limit for release checks | Later |
| `GGG_CLIENT_SECRET` | Worker secret (staging + prod) | GGG OAuth (confidential client) | After GGG approves the app |
| `BETA_TESTERS` | Worker secret (staging + prod) | Private beta: hashes of tester codes (`npm run tester-code`) | Later (with the other Worker secrets) |

## 1. App update signing (do this before releasing v0.2.0)

The app only installs updates signed with this key. The public half is in
`src-tauri/tauri.conf.json` (safe to be public). The private half and its password are on your PC:

- `%USERPROFILE%\.tauri\poe2-filter-updater.key`
- `%USERPROFILE%\.tauri\poe2-filter-updater.password.txt`

Set them as repo secrets (PowerShell; the values go straight from the files to GitHub):

```powershell
Get-Content -Raw "$env:USERPROFILE\.tauri\poe2-filter-updater.key" | gh secret set TAURI_SIGNING_PRIVATE_KEY --repo mohamedmoheyeldin/poe2-filter-updater
Get-Content -Raw "$env:USERPROFILE\.tauri\poe2-filter-updater.password.txt" | gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD --repo mohamedmoheyeldin/poe2-filter-updater
```

**Back up both files** (e.g. in a password manager). If they're lost, installed apps can't be updated
any more. Users would have to download a new version by hand, and you'd ship a new public key.

Without these secrets, the release build fails at the signing step.

## 2. Cloud Worker secrets (when staging is live)

Run inside `cloud/`. Each command prompts for the value; nothing is stored in files or shell history.

```sh
# 32 random bytes, base64. Generate and paste at the prompt:
#   PowerShell: [Convert]::ToBase64String((1..32 | % { Get-Random -Max 256 }))   (or: openssl rand -base64 32)
npx wrangler secret put TOKEN_KEY_V1 --env staging
npx wrangler secret put SESSION_PEPPER --env staging
npx wrangler secret put GITHUB_TOKEN --env staging      # fine-grained, read-only, public repos

# Production (use different random values than staging):
npx wrangler secret put TOKEN_KEY_V1
npx wrangler secret put SESSION_PEPPER
npx wrangler secret put GITHUB_TOKEN
```

After GGG approves the application:

```sh
npx wrangler secret put GGG_CLIENT_SECRET --env staging
npx wrangler secret put GGG_CLIENT_SECRET
```

`GGG_CLIENT_ID` isn't secret. It goes in `cloud/wrangler.jsonc` → `vars`.

**Private beta testers (`BETA_TESTERS`).** While `BETA_GATE` is `"on"` in `wrangler.jsonc` (the
default), only testers get past the "Private beta" page, the API, sign-in and the app's Cloud Sync
panel. Manage testers with one command (inside `cloud/`, with `npx wrangler login` done):

```sh
npm run tester-code -- eldin            # new code for eldin (replaces an old one)
npm run tester-code -- friend1          # another tester
npm run tester-code -- --remove friend1 # lock friend1 out
npm run tester-code -- --list           # who has access
```

Each new code (`P2F-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX`, 150 random bits) is printed **once**:
save it and give it to the tester privately. The script keeps only the codes' SHA-256 hashes, in
`cloud/.testers.local` (git-ignored), and uploads the whole list as the `BETA_TESTERS` secret to
staging and production itself, so nothing is copied by hand. A lost code can't be recovered;
make a new one.

Testers enter the code once, in the app's Cloud Sync panel or on the website. Wrong codes are
limited to 5 tries a minute per IP. To open cloud sync to everyone, set `BETA_GATE` to `"off"` and deploy.

**Token key rotation:** add `TOKEN_KEY_V2` and set `TOKEN_KEY_CURRENT` to `"2"` in `wrangler.jsonc`.
Rows sealed with V1 still open, and are re-sealed with V2 on their next refresh. Remove V1 only once no
rows use it (`SELECT COUNT(*) FROM tokens WHERE key_version = 1`).

## 3. Connect the repo to Cloudflare (so deploys are automatic)

Do these once, in order. After that, every push to `main` that touches `cloud/` deploys to
**staging.poe2filters.com**, and a `cloud-v*` tag deploys to **poe2filters.com**.

**Step 1: let Claude create the Cloudflare resources.** On your PC:

```powershell
cd C:\Projects\poe2-filter-updater\cloud
npx wrangler login        # opens the browser; allow access for the GamzoTop account
npx wrangler whoami       # should show your account
```

Then tell Claude "wrangler is logged in". Claude creates the D1 databases, R2 buckets and queues
(staging and production), puts the database IDs into `wrangler.jsonc`, and pushes.

**Step 2: make an API token for GitHub.**

1. dash.cloudflare.com → **Manage account → Account API tokens** → **Create Token**.
2. Next to **Edit Cloudflare Workers**, select **Use template**.
3. Under **Permissions**, make sure these rows exist (add the missing ones with **+ Add more**):

   | Type | Permission | Access |
   |---|---|---|
   | Account | Workers Scripts | Edit |
   | Account | D1 | Edit |
   | Account | Workers R2 Storage | Edit |
   | Account | Queues | Edit |
   | Zone | Workers Routes | Edit |

4. **Account Resources:** Include → *GamzoTop* (your account).
   **Zone Resources:** Include → Specific zone → `poe2filters.com`, and add another → `poe2filtes.com`.
5. **Continue to summary** → **Create Token**. Copy the token (it's shown once).

**Step 3: give GitHub the token and your account ID.** Your account ID is the long hex part of
any dashboard address: `dash.cloudflare.com/<account ID>/...` (also on *Account home* → *Account details*).

```powershell
cd C:\Projects\poe2-filter-updater
gh secret set CLOUDFLARE_API_TOKEN      # paste the token at the prompt
gh secret set CLOUDFLARE_ACCOUNT_ID     # paste the account ID at the prompt
```

**Step 4: set the Worker secrets** (section 2 above): `TOKEN_KEY_V1`, `SESSION_PEPPER`,
`GITHUB_TOKEN` and `BETA_TESTERS`, for staging and production.

**Step 5: first deploys.** Tell Claude, or do it yourself:

```powershell
gh workflow run Cloud                                   # staging
git tag cloud-v0.1.0; git push origin cloud-v0.1.0     # production
```

Cloudflare attaches the domains and makes their certificates on the first production deploy
(`poe2filters.com`, `www.`, and `poe2filtes.com` + `www.`, which redirect to poe2filters.com).
Check `https://poe2filters.com/api/health`.

Until the two GitHub secrets exist, the Cloud workflow runs the tests and skips deploying.

## Releases: one quirk

On this repo, the workflow's built-in token can't create a GitHub release ("Resource not accessible
by integration"), even with `contents: write`. It can upload files to a release that already exists.
So for each app version, push the tag, then create the release with your own login right away.
The build takes several minutes before it uploads, so the release is there in time:

```sh
git tag -a v0.2.0 -m "PoE2 Filter Updater 0.2.0"
git push origin v0.2.0
gh release create v0.2.0 --verify-tag --title "PoE2 Filter Updater 0.2.0" --notes "..."
```

If the build finishes first and fails at "create a release", create the release and re-run the failed jobs:
`gh run rerun <run-id> --failed`.
