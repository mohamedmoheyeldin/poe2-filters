# Secrets: what they are, where they live, who sets them

Secrets are never committed, never pasted into chat and never printed in logs.
Each one is set by you with a command that reads the value from a file or prompts for it.

## Status

| Secret | Where | Needed for | Status |
|---|---|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | GitHub repo secret | Signing app updates (v0.4.0+) | **To do** |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | GitHub repo secret | Same | **To do** |
| `SIGNPATH_API_TOKEN` | GitHub repo secret | Windows code signing (SignPath) | After SignPath approves |
| `SIGNPATH_ORGANIZATION_ID` | GitHub repo **variable** | Same; switches Windows signing on | After SignPath approves |
| `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY` | GitHub repo secrets | Mac signing (Developer ID) | **To do** |
| `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` | GitHub repo secrets | Mac notarization | **To do** |
| `TAURI_SIGNING_PRIVATE_KEY` (+ password) in the **deploy** job | Same two GitHub repo secrets, read by `ci.yml` | Signing the Adaptive Filtering data pack during the site build. Without them the pack is published unsigned and apps keep their built-in pack. | Uses the secrets above |
| `REPORTS_GITHUB_TOKEN` | Worker secret (optional) | Filing /report messages as GitHub issues (fine-grained token: this repository, Issues read and write). Without it reports are stored and, if alert email is set, emailed. | **To do (optional)** |
| `SONAR_TOKEN` | GitHub repo secret | SonarQube Cloud code quality scan (the scan job in `ci.yml`). Made on sonarcloud.io under My Account > Security. Without it the scan is skipped. | **To do** |
| `CLOUDFLARE_API_TOKEN` | GitHub repo secret | CI deploys of the cloud Worker | Set (2026-12-07) |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub repo secret | Same, and the Cloudflare usage report | Set (2026-12-07) |
| `CF_ANALYTICS_TOKEN` | GitHub repo secret **and** Worker secret | Cloudflare usage report and usage alert emails (read-only: Account Analytics Read) | **To do** ([USAGE-ALERTS.md](USAGE-ALERTS.md)) |
| `CF_ACCOUNT_ID` | Worker secret | Usage alert emails | **To do** |
| `ALERT_EMAIL_TO` | Worker secret | Usage alert emails (a verified Email Routing address) | **To do** |
| `TOKEN_KEY_V1` | Worker secret | Encrypting GGG tokens at rest | Set |
| `SESSION_PEPPER` | Worker secret | Hashing session/device tokens, tester passes | Set |
| `GITHUB_TOKEN` | Worker secret | Required: GitHub refuses anonymous requests from Cloudflare | Set (renew yearly) |
| `GGG_CLIENT_SECRET` | Worker secret | GGG OAuth (confidential client) | After GGG approves the app |
| `BETA_TESTERS` | Worker secret | Private beta: hashes of tester codes (`npm run tester-code`) | Set (via `npm run tester-code`) |

## 1. App update signing (do this before releasing v0.4.0)

The app only installs updates signed with this key. The public half is in
`src-tauri/tauri.conf.json` (safe to be public). The private half and its password are on your PC:

- `%USERPROFILE%\.tauri\poe2-filter-updater.key`
- `%USERPROFILE%\.tauri\poe2-filter-updater.password.txt`

Set them as repo secrets (PowerShell; the values go straight from the files to GitHub):

```powershell
Get-Content -Raw "$env:USERPROFILE\.tauri\poe2-filter-updater.key" | gh secret set TAURI_SIGNING_PRIVATE_KEY --repo mohamedmoheyeldin/poe2filters.com
Get-Content -Raw "$env:USERPROFILE\.tauri\poe2-filter-updater.password.txt" | gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD --repo mohamedmoheyeldin/poe2filters.com
```

**Back up both files** (e.g. in a password manager). If they're lost, installed apps can't be updated
any more. Users would have to download a new version by hand, and you'd ship a new public key.

Without these secrets, the release build fails at the signing step.

## 2. Cloud Worker secrets (all set on 2026-12-07)

Run inside `cloud/`. Each one makes a random value and sends it straight to Cloudflare:

```powershell
function New-Key { [Convert]::ToBase64String((1..32 | % { [byte](Get-Random -Max 256) })) }
New-Key | npx wrangler secret put TOKEN_KEY_V1
New-Key | npx wrangler secret put SESSION_PEPPER      # changing it signs everyone out
Get-Clipboard | npx wrangler secret put GITHUB_TOKEN   # fine-grained, public repos read-only
```

Usage alerts (optional, [USAGE-ALERTS.md](USAGE-ALERTS.md)): `CF_ACCOUNT_ID`, `CF_ANALYTICS_TOKEN`
(Account Analytics: Read only) and `ALERT_EMAIL_TO` (a verified Email Routing address). Off until all
three are set.

After GGG approves the application: `npx wrangler secret put GGG_CLIENT_SECRET`, put the
client ID in `wrangler.jsonc` → `GGG_CLIENT_ID`, and set `GGG_DEMO` to `"off"`.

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
poe2filters.com itself, so nothing is copied by hand. A lost code can't be recovered;
make a new one.

Testers enter the code once, in the app's Cloud Sync panel or on the website. Wrong codes are
limited to 5 tries a minute per IP. To open cloud sync to everyone, set `BETA_GATE` to `"off"` and deploy.

**Token key rotation:** add `TOKEN_KEY_V2` and set `TOKEN_KEY_CURRENT` to `"2"` in `wrangler.jsonc`.
Rows sealed with V1 still open, and are re-sealed with V2 on their next refresh. Remove V1 only once no
rows use it (`SELECT COUNT(*) FROM tokens WHERE key_version = 1`).

## 3. Repo ↔ Cloudflare (done 2026-12-07)

- GitHub repo secrets `CLOUDFLARE_API_TOKEN` (account token "github-poe2filters-deploy": Workers
  Scripts/Admin, Workers Routes, D1, R2, Queues edit, Account Settings read; zone poe2filters.com)
  and `CLOUDFLARE_ACCOUNT_ID`.
- `npx wrangler login` on your PC, so Claude can manage resources.
- Every push to `main` that touches `cloud/` deploys to https://poe2filters.com after the tests pass.

## 4. Windows code signing (SignPath Foundation)

Policy: [CODE_SIGNING.md](CODE_SIGNING.md). The release workflow's `windows-publish` job sends the
two Windows installers to SignPath, waits for your approval on signpath.io, then signs them again for
the updater and attaches them to the release. Until `SIGNPATH_ORGANIZATION_ID` is set, it publishes
them unsigned, exactly as before.

After SignPath Foundation approves the project, on signpath.io:

1. Turn on multi-factor authentication for your SignPath user (GitHub's must be on too).
2. Organization: add the predefined trusted build system **GitHub.com** and install the SignPath GitHub
   App on this repository.
3. Project slug **`poe2-filters`**, linked to the GitHub.com trusted build system and this repository.
4. Artifact configuration slug **`windows-installers`** (make it the default): paste
   [`.signpath/artifact-configurations/windows-installers.xml`](../.signpath/artifact-configurations/windows-installers.xml).
5. Signing policies: SignPath sets up **`test-signing`** and **`release-signing`**. You're the approver
   of both. If SignPath names them differently, set the repo variables `SIGNPATH_TEST_POLICY` /
   `SIGNPATH_RELEASE_POLICY` (and `SIGNPATH_PROJECT_SLUG` for a different project slug).
6. Create a CI user (or an API token for your own user) with *Submitter* rights on both policies.

Then on GitHub:

```powershell
gh secret set SIGNPATH_API_TOKEN --repo mohamedmoheyeldin/poe2filters.com          # paste the token when asked
gh variable set SIGNPATH_ORGANIZATION_ID --repo mohamedmoheyeldin/poe2filters.com --body "<organization id>"
```

Test it without a release: Actions → Release → Run workflow, tick **sign**. That uses `test-signing`
and keeps the result as the `windows-signed` workflow artifact. Real releases (tags) use `release-signing`.
Each signing request waits for your approval on signpath.io (up to 5 hours).

## 5. Mac signing and notarization (Apple Developer ID)

Without these the Mac app is signed ad hoc, and players must click Open Anyway the first time.
With them, Tauri signs the app with your Developer ID, sends it to Apple for notarization and staples
the ticket, so it opens normally.

1. On a Mac: Keychain Access → Certificate Assistant → *Request a Certificate From a Certificate
   Authority*, save to disk. On developer.apple.com → Certificates → **+** → **Developer ID Application**,
   upload that request, download the `.cer` and double-click it (login keychain).
2. Keychain Access → My Certificates → expand the certificate → right-click the private key → Export
   as `.p12` with a strong password. Then `openssl base64 -A -in cert.p12 -out cert-base64.txt`.
3. The identity name: `security find-identity -v -p codesigning` shows
   `Developer ID Application: <Your Name> (<TEAMID>)`.
4. App-specific password: account.apple.com → Sign-In and Security → App-Specific Passwords.
   Team ID: developer.apple.com → Account → Membership details.

```sh
gh secret set APPLE_CERTIFICATE --repo mohamedmoheyeldin/poe2filters.com < cert-base64.txt
gh secret set APPLE_CERTIFICATE_PASSWORD --repo mohamedmoheyeldin/poe2filters.com      # the .p12 password
gh secret set APPLE_SIGNING_IDENTITY --repo mohamedmoheyeldin/poe2filters.com          # "Developer ID Application: ..."
gh secret set APPLE_ID --repo mohamedmoheyeldin/poe2filters.com                        # your Apple ID email
gh secret set APPLE_PASSWORD --repo mohamedmoheyeldin/poe2filters.com                  # the app-specific password
gh secret set APPLE_TEAM_ID --repo mohamedmoheyeldin/poe2filters.com
```

Delete `cert.p12` and `cert-base64.txt` afterwards (keep a backup of the `.p12` in your password manager).

## Releases: one quirk

On this repo, the workflow's built-in token can't create a GitHub release ("Resource not accessible
by integration"), even with `contents: write`. It can upload files to a release that already exists.
So for each app version, push the tag, then create the release with your own login right away.
The build takes several minutes before it uploads, so the release is there in time:

```sh
git tag -a v0.4.0 -m "PoE2 Filter 0.4.0"
git push origin v0.4.0
gh release create v0.4.0 --verify-tag --title "PoE2 Filter 0.4.0" --notes "..."
```

If the build finishes first and fails at "create a release", create the release and re-run the failed jobs:
`gh run rerun <run-id> --failed`.
