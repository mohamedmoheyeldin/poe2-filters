# Public release checklist

> **Note (December 10, 2026):** publishing, publisher profiles, ratings, reports and top lists were retired. Mentions of them below are history. See [RETIRED-PUBLISHING.md](RETIRED-PUBLISHING.md).

How poe2filters.com, the desktop app and this repository go from private beta to public.
Work happens on `dev`. **Only Eldin merges `dev` into `main`, and pushing to `main`
deploys the website** (`.github/workflows/cloud.yml`).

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

## What only Eldin can do, in order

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

### 2. Merge `dev` into `main` (Eldin only)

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
- [ ] Desktop app: set the two app-signing secrets ([SECRETS.md](SECRETS.md) §1), then tag and release v0.3.0 (Beta V1). Without the secrets the release job fails on purpose.
- [ ] After the release: `https://github.com/mohamedmoheyeldin/poe2-filters/releases/latest/download/latest.json` must open (the app's updater reads it). Until a release has it, the app's "Check for updates" says it's the newest version. People on v0.1.0 download Beta V1 once by hand; later versions install by themselves.
- [ ] PoE2 1.0 (December 11): follow [LAUNCH-1.0.md](LAUNCH-1.0.md).
- [ ] Watch the Worker's logs for a day (Cloudflare › Workers › Logs) and `/api/health`.

## Not part of launch

Path of Exile account sync stays switched off (`FEATURE_POE_SYNC`) until Grinding Gear Games approves the
application ([FUTURE-GGG.md](FUTURE-GGG.md)).

## Release log

- **2026-12-10, Beta V6 (app build 0.8.0), Adaptive Filtering.** Eldin authorized this merge to
  `main` for this one task in his spec of 2026-12-10 05:41 UTC (Phase 7). Cut with
  `node scripts/release.mjs "Beta V6" 0.8.0` on `release/adaptive-filtering` (from `dev`), merged
  into `main` when every check passed, then synced back into `dev`. The app tag `v0.8.0` is pushed
  from Eldin's PC after his OK. The rule for everything else stays: nothing goes to `main` without
  Eldin's go-ahead.
