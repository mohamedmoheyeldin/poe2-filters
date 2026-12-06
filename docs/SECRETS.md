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

**Token key rotation:** add `TOKEN_KEY_V2` and set `TOKEN_KEY_CURRENT` to `"2"` in `wrangler.jsonc`.
Rows sealed with V1 still open, and are re-sealed with V2 on their next refresh. Remove V1 only once no
rows use it (`SELECT COUNT(*) FROM tokens WHERE key_version = 1`).

## 3. CI deploy secrets (when you want GitHub to deploy the Worker)

Create a Cloudflare API token (dash.cloudflare.com → My Profile → API Tokens) with
*Workers Scripts: Edit*, *D1: Edit*, *Workers R2 Storage: Edit*, *Queues: Edit*, scoped to your account. Then:

```sh
gh secret set CLOUDFLARE_API_TOKEN --repo mohamedmoheyeldin/poe2-filter-updater      # prompts for the value
gh secret set CLOUDFLARE_ACCOUNT_ID --repo mohamedmoheyeldin/poe2-filter-updater     # prompts for the value
```

Until these exist, the cloud workflow runs the tests and skips deploying.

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
