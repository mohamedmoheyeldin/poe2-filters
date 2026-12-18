# Public release checklist

> **Note (December 10, 2026):** publishing, publisher profiles, ratings, reports and top lists were retired. Mentions of them below are history. See [RETIRED-PUBLISHING.md](RETIRED-PUBLISHING.md).

How poe2filters.com, the desktop app and this repository go from private beta to public.
Work happens on `dev`. **Only the owner (or Claude with his go-ahead) merges `dev` into `main`; a merge into
`main` deploys the website and, when the app's build changed, releases the app** (the last stage of `.github/workflows/ci.yml`, see [CI.md](CI.md)).

Last audit: December 7, 2026.

## Already in place (checked in the audit)

| Area | State |
|---|---|
| Security headers | Every response: strict CSP (`'self'` only, plus GGG's image server and Turnstile when on), HSTS, `nosniff`, `no-referrer`, `frame-ancestors 'none'`, COOP. Inline scripts are blocked. |
| Rate limits | Every `/api/*` call: 60 a minute per IP and per signed-in account. Tester codes: 5 a minute per IP. Downloads, sign-in and publishing have their own limits; publishers are capped per IP per day. |
| Health check | `GET /api/health` (open even while the beta gate is on). |
| Search and sharing | Each public page has its own title, description, canonical link and share card; `/` and `/guide` have JSON-LD. `sitemap.xml` lists the pages, every live filter and every creator. |
| Beta gate | `BETA_GATE` in `cloud/wrangler.jsonc`. While it's on: `robots.txt` says `Disallow: /`, private pages send `x-robots-tag: noindex`. Turning it off opens `robots.txt` with the sitemap by itself. |
| 404 pages | Unknown addresses, and filter or creator pages that don't exist, show the site's own "Page not found" with a real 404 status and `noindex`. |
| Mobile | No sideways scrolling on any public page at 390 px wide. |
| Accessibility | axe (WCAG 2 A/AA) is clean on every public page except the loot labels in the home page's preview, which use the game's own colors on purpose. |
| Repo | MIT `LICENSE`, `README`, `CONTRIBUTING`, `CODE_OF_CONDUCT`, `SECURITY` (private reporting is on), issue and PR templates, Dependabot, secret scanning with push protection. No secrets or keys in any file or in history. |
| CI | Split by area. App changes (src-tauri/, ui/, root package files) run only the app tests; website changes (cloud/, web/, design/, scripts/) run only the website tests and, on main, the deploy. Every pull request still reports the required checks **Cloud tests** (also the US English check, always) and **App tests**, which pass when their area didn't change. |
| Credits | the base filter named in the footer, on filter pages, on /about and in every file's CREDITS (MIT). GGG trademark line in the footer. |

## What only the owner can do, in order

### 1. Before merging

- [ ] **Protect `main`** (GitHub: Settings › Branches › Add rule for `main`): require a pull request and
      the checks **Cloud tests** and **App tests**. Right now `main` has no protection, so a direct push would deploy.
- [ ] **Hide your email on new commits**: GitHub › Settings › Emails › turn on *Keep my email addresses private*,
      and run `git config --global user.email "70533407+mohamedmoheyeldin@users.noreply.github.com"` on your PC.
      Past commits in this public repo already show your Gmail address as their author; that can only be
      changed by rewriting the whole history, which we don't recommend.
- [ ] **Cloudflare secrets**: in `cloud/`, run `npx wrangler secret list` and check that `TOKEN_KEY_V1`,
      `SESSION_PEPPER`, `GITHUB_TOKEN` and `BETA_TESTERS` are there. (`GGG_CLIENT_SECRET` waits for GGG.)
- [ ] **Robot check for publishing (recommended before opening to everyone)**: make a Turnstile widget for
      poe2filters.com in the Cloudflare dashboard, put its site key in `TURNSTILE_SITE_KEY` in
      `cloud/wrangler.jsonc`, and run `npx wrangler secret put TURNSTILE_SECRET`.
- [ ] **Domain**: in Cloudflare › Workers › `poe2-filter-updater-cloud` › Domains, check that
      `poe2filters.com` and `www.poe2filters.com` are attached (`www` redirects to
      `https://poe2filters.com`).
- [ ] **Look at the latest site and app locally** and say go.

### 2. Merge `dev` into `main` (the owner only)

Open a pull request from `dev` to `main`, wait for the checks, and merge it yourself.
The **Cloud** workflow then applies the database migrations and deploys to poe2filters.com
(the `production` environment may ask you to approve the deploy on the Actions tab).
The beta gate is still on at this point, so only testers see the new site.

### 3. Test the live site with your tester code

- [ ] `https://poe2filters.com/api/health` answers `"ok": true` and shows a `latest_sha`.
- [ ] Home, /filters, one filter page, /editor, /guide, /desktop, /console, /campaign, /about, /privacy, /terms open.
- [ ] Download a filter, load it in game (`/itemfilter <name>` in chat).
- [ ] Make a publisher profile and publish a test filter, then remove it.
- [ ] Paste a filter link into Discord: the share card shows.

### 4. Turn off the beta gate

In `cloud/wrangler.jsonc` set `"BETA_GATE": "off"`, commit to `dev`, and merge to `main` the same
way (or ask Claude to open the pull request). After the deploy:

- [ ] A private window opens `https://poe2filters.com/filters` without asking for a code.
- [ ] `https://poe2filters.com/robots.txt` shows `Allow: /` and the sitemap line.

To close it again quickly: set it back to `"on"` and deploy, or roll back with `npx wrangler rollback` in `cloud/`.

### 5. After launch

- [ ] Add the site to Google Search Console and Bing Webmaster Tools and submit `https://poe2filters.com/sitemap.xml`.
- [x] The /design page's GitHub links point at `main`.
- [x] Desktop app: set the two app-signing secrets ([SECRETS.md](SECRETS.md) §1). Releases now tag and publish themselves on a merge into `main` (see below).
- [ ] After the release: `https://github.com/mohamedmoheyeldin/poe2filters.com/releases/latest/download/latest.json` must open (the app's updater reads it). Until a release has it, the app's "Check for updates" says it's the newest version. People on v0.1.0 download Beta V1 once by hand; later versions install by themselves.
- [ ] PoE2 1.0 (December 11): follow [LAUNCH-1.0.md](LAUNCH-1.0.md).
- [ ] Watch the Worker's logs for a day (Cloudflare › Workers › Logs) and `/api/health`.

## Not part of launch

Path of Exile account sync stays switched off (`FEATURE_POE_SYNC`) until Grinding Gear Games approves the
application ([FUTURE-GGG.md](FUTURE-GGG.md)).

## App releases: the short path

An app release is one merge into `main`. No PC, no tag to push: the **Release on main** workflow
(`.github/workflows/release-on-main.yml`) does the rest. The only click left is the SignPath
approval, once Windows code signing is on.

1. On a `feature/release-<name>` branch from `dev`, run
   `node scripts/release.mjs "Beta V10" 0.12.0`. It turns the changelog's Unreleased section into the
   release and sets the name and build everywhere (`src-tauri/tauri.conf.json`, `Cargo.toml`,
   `Cargo.lock`, `main.rs`, the website's version, the files made from the changelog).
   A release with no app change uses `--site-only`: the build stays, so no app release happens.
   Pull request into `dev`, merge when green.
2. Pull request from `dev` into `main`, merge it with a **merge commit** when **App tests** and
   **Cloud tests** pass.
3. That merge starts, by itself:
   - the **CI** workflow, which deploys the website;
   - **Release on main**: *New app version?* sees that no tag `v0.12.0` exists, checks the release
     name matches everywhere and that the build is newer than every earlier tag, and tags the
     commit. Then the **Updater self-test** (about 12 minutes), then **Release** (tests, Windows,
     macOS universal and Linux builds, update signatures, the GitHub release named
     "PoE2 Filters Beta V10" with `latest.json`). About 35 minutes in all. The release stays a
     **draft** until the last job has attached the Windows files and checked that `latest.json`
     lists Windows, macOS and Linux; only then is it published as the latest release. Before that,
     players' apps and the site keep seeing the previous release;
   - finally *Merge main back into dev*, which merges `main` into `dev` and rebuilds the files made
     from the changelog, so the next release starts clean. This runs after every merge into
     `main`, app release or not.
4. Check: `https://github.com/mohamedmoheyeldin/poe2filters.com/releases/latest/download/latest.json`
   shows the new version and has `windows-x86_64`, `darwin-aarch64`, `darwin-x86_64` and
   `linux-x86_64` entries.

If something fails: open **Release on main** on the Actions tab and press **Re-run failed jobs**
(the tag stays, the failed builds run again, and the draft is published at the end). A fresh run of the whole workflow would see the tag
and skip the release. If a release must start over completely, delete the GitHub release and the
tag, then run **Release on main** by hand ("Run workflow" on `main`). If *Merge main back into dev*
reports a clash, merge `main` into a branch off `dev` and open a pull request.

Why a workflow calls **Release** instead of the tag starting it: a tag pushed with the workflow's
own token never starts another workflow. A tag pushed by hand still starts **Release** by itself.

What a release attaches: `-setup.exe` (Windows), `.dmg` (macOS), `.AppImage` and `.deb` (Linux) to
download, plus the updater's own files (`latest.json`, the `.sig` files, `.app.tar.gz`, and the
`.msi`, which exists only so apps installed from an older `.msi` keep updating).

### Hotfix on a patch day (about 30 minutes, most of it waiting for builds)

1. Branch `hotfix/<what>` from `main`, fix, and cut the patch build with
   `node scripts/release.mjs "<next name>" 0.12.1`. Pull request into `main`;
   **App tests** and **Cloud tests** must pass.
2. Merge. **Release on main** tags `v0.12.1`, runs the updater self-test and publishes the
   release (about 35 minutes), then merges `main` back into `dev` by itself.

### What never needs an app release

The app only carries code. Everything players see change from day to day comes from the website:

- filters, looks, item tiers, strictness rules, sounds and prices: built by the site (a deploy of
  `main`, or the site's own 30-minute job) and downloaded by the app on its schedule;
- the lists the app shows (looks, classes, release notes): read from poe2filters.com.

So a new league's items, a tier change or a new look ships with a website deploy alone. A changed
log line in the game is the exception when the reading code itself must change: see
`src-tauri/tests/fixtures/client-logs/README.md`.

## Testing the updater before a release

Never publish a public release to test the updater.

**Automatic (Linux, every time):** the *Updater self-test* workflow, or `bash scripts/updater-selftest.sh`
on a Linux machine. It builds an old and a new version with throwaway keys and a feed on
127.0.0.1, then checks that the update installs, that settings and files are kept, and that an
update signed with another key, changed after signing, or not signed at all is refused.

**By hand (Windows and macOS, before a release that changes the updater, Tauri, or signing):**

1. On a test PC, install the previous public version from the Releases page. Change a setting
   and install a filter.
2. Actions > Release > "Run workflow" on the release branch. This builds everything with the real
   signing key and keeps the installers as workflow artifacts. It publishes nothing.
3. Download the new installer from that run and install it over the old version. The app must
   start, and still show the changed setting and the installed filter. This is the same installer
   the updater would run, so it proves the install and the kept data on that system.
4. Merge the release into `main` (it tags and publishes by itself). Then, on a second PC (or after putting the previous version back), open the
   app and press "Check for updates": it must find the new version, install it and restart.
5. If step 4 fails: delete the release. Players on the old version are untouched, because their
   app only moves forward on a valid, signed `latest.json`. Fix, and tag the next patch version.

What the hand check can't show is the refusal of a bad update; the automatic test covers that
with the same updater code on Linux.

The signature check itself can't be switched off from outside: the public key is compiled into
the app (`src-tauri/tauri.conf.json`), and the update files are signed in the Release workflow with
the `TAURI_SIGNING_PRIVATE_KEY` secret. **Never change that key pair**: installed apps would
refuse every later update. If the private key is ever lost or leaked, see `SECRETS.md`.

## Release log

- **2026-12-10, Beta V6 (app build 0.8.0), Adaptive Filtering.** The owner authorized this merge to
  `main` for this one task in his spec of 2026-12-10 05:41 UTC (Phase 7). Cut with
  `node scripts/release.mjs "Beta V6" 0.8.0` on `release/adaptive-filtering` (from `dev`), merged
  into `main` when every check passed, then synced back into `dev`. The app tag `v0.8.0` is pushed
  from the owner's PC after his OK. The rule for everything else stays: nothing goes to `main` without
  The owner's go-ahead.
- **2026-12-11, Beta V10 (app build 0.12.0), the quality fixes.** The first release cut without a
  PC: merged into `main` and tagged, built and published by **Release on main**. The owner gave full
  control to merge and release on 2026-12-11.
