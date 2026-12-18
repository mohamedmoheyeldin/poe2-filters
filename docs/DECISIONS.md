# Decisions

Dated. **Open** items need the owner's answer; nothing irreversible is decided without him.

## 2026-12-10: Adaptive Filtering (Beta V6)

### Made (by the owner's spec, 05:41 and 05:43 UTC)
- **LootSync becomes Adaptive Filtering**, with the fixed names Level Awareness, Class Awareness, Adaptive Intensity, Always Show Valuables, Why Hidden, Reload Alert. Old pages redirect, old settings migrate.
- **Three licenses**: code Apache 2.0 + NOTICE, engine and data packs proprietary (own folders, own LICENSE), filters CC BY 4.0. Versions up to Beta V5 stay MIT. See LICENSING.md. A lawyer should review.
- **One changelog** (`docs/CHANGELOG.md`) feeds /changelog, its feed, /desktop/whats-new and the app's "What's new". Every pull request adds to Unreleased; CI checks it.

### Made while building (reversible; say if any should change)
- **"Only tell me" (Suggest) mode removed.** Adaptive Filtering always keeps one file and the Reload Alert says when it changed. A second mode that only suggests would need its own files per strictness and class, which is what the feature replaces.
- **The separate per-class filter versions are no longer what the app switches between.** Class Awareness is a layer on top of the look, so it can dim before it hides and can follow the ascendancy. The site's manual class pick stays, labeled as the static version.
- **Neutral wording instead of "We"** in the popup and pages. The spec's sample sentences say "We"; the project rule (one developer, never "we") wins, so the text says "the app" or "I".
- **Fifth intensity step is named "Maximum"** (Gather Everything, Relaxed, Balanced, Focused, Maximum).
- **No automatic reload, ever**, and no "hold a key to reload" helper: anything that sends input to the game is against GGG's rules. The player presses Reload.
- **Reports**: /report stores each report in the site's own database first (table `site_reports`), then files a GitHub issue if `REPORTS_GITHUB_TOKEN` is set, else emails it if alert email is set. Contact details never go into a public issue. Screenshots can't be uploaded on /report (no file storage cost, no moderation); they can be added to the GitHub issue.
- **The app sends nothing** for "Report a problem": it prepares text the player reads and copies.
- **CC BY 4.0 legal text is linked, not copied**, in `filters/LICENSE` and in each filter's notice (the license allows a link). The full text could not be fetched from the build environment.
- **Demo video**: a slot exists on /adaptive (`DEMO_VIDEO` in `web/src/pages/adaptive.tsx`), hidden until a real recording is added.
- **Report IP hashes** are cleared after 8 days (privacy page says so).

### Open (owner)
- Lawyer review of the three licenses, especially the proprietary one.
- `REPORTS_GITHUB_TOKEN` (optional): a fine-grained token with Issues write on this repository, as a Worker secret, so reports become issues.
- The deploy job needs `TAURI_SIGNING_PRIVATE_KEY` (+ password) to sign data packs; they are repository secrets already used by the app release job.
- Existing page descriptions mention "Path of Exile 2" (needed to say what the site is). ToS 7g forbids using GGG's marks in meta tags to mislead; the new pages' descriptions avoid GGG's company name. Decide whether to reword the older ones.

## 2026-12-07

### Made (reversible)
- **pathofexile.com sign-in parked** (plan 0.6). `FEATURE_POE_SYNC` var, off in `wrangler.jsonc`, on in tests. Off: `/oauth/*` and `/demo/*` return 404; the editor's "Log in on pathofexile.com", "Log in to sync", the Account settings panel and sign-in texts are hidden; the site header has no "Sign in". Code and tests kept. Turn back on by setting the var to `"on"`.
- **One preview component.** The React `LootPreview` is used on the website. The editor (vanilla TS) shows it through `/embed/preview` in a same-site frame (postMessage), not a second copy. `/embed/*` pages allow `frame-ancestors 'self'`; every other page stays `'none'`. The desktop app can load the same page.
- **Preview font:** Alegreya SC (SIL OFL), already self-hosted. Fontin is the game's look but its license must be checked first (see Open).
- **Preview sounds:** our own synthesized chimes (WebAudio), no game audio.
- **Preview grounds:** our own canvas art; the player's own screenshot (kept in their browser); `/img/grounds/` only for images the owner has the rights to. No game screenshots shipped.
- **Desktop app stack (plan section 3):** Tauri 2 (web front end), so it can show the shared preview page directly.
- **Home page preview** fetches the base's real strict filter from `/api/editor/base`. While the beta gate is on in production that route is closed to the public, so visitors see the hand-made fallback pile.

- **Filter header (owner's request):** filters made here get our header (name, version from 0.1.0, author PoE2 Filters, co-author the player, our links). the base filter is MIT-licensed, which requires keeping his copyright line and the license text in copies, so they stay in a "Based on" section at the end of the header. Plain the base filter downloads (desktop app) keep his original header.
- **Class medallions** are our own symbols drawn in the game site's style. GGG's class art and emblems aren't used (no permission).
- **Privacy policy and terms** rewritten to match the product with sign-in parked (no accounts). Real-money trading lines removed at the owner's request.

- **Publisher keys brought forward** (2026-12-07). How they fit the working code:
  - A publisher is a `publishers` row (plan section 11 columns, plus tag, created_ip, last_used_at) and also a `users` row with the same id (`pub_…`, status `publisher`), so filters keep one owner column for publishers and the parked GGG accounts. The sync cron ignores `publisher` rows.
  - The key (`p2fk_` + 32 random bytes) goes in an `X-Publisher-Key` header; only SHA-256(pepper:key) is stored. Browsers never send it on their own, so no CSRF token is needed; changes from other sites' pages are refused by Origin.
  - Display names aren't unique; the 4-character tag is shown with them. Names can't contain `#` and a few names are reserved (PoE2 Filters, the base filter, admin, GGG…).
  - Avatars: the class medallions, or a pattern generated from the profile id. No uploads.
  - Ratings and reports need no account: one per publisher, signed-in account, or hashed IP. `ratings.account_uuid` became `rater` and `reports.account_uuid` became `reporter` (migration 0010).
  - Turnstile is checked only when the `TURNSTILE_SECRET` secret is set, so tests and local dev work without it.
  - Admin "hide" is a new filter status `hidden` (reversible); "take down" still sets `removed`.
- **To switch Turnstile on** (owner): in the Cloudflare dashboard, Turnstile › Add widget for poe2filters.com (managed mode). Put the site key in `cloud/wrangler.jsonc` as `TURNSTILE_SITE_KEY`, then run `cd cloud` and `npx wrangler secret put TURNSTILE_SECRET` and paste the secret key when asked.

- **Cloudflare Access for admin** (code ready, 2026-12-07): when `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` are set, `/api/admin/*` only accepts a verified Access login (RS256 token checked in `cloud/src/admin/access.ts`), optionally only `ACCESS_ADMINS` emails. To switch it on (owner): Cloudflare dashboard › Zero Trust › Access › Applications › Add a self-hosted application for `poe2filters.com/admin` and `poe2filters.com/api/admin`, policy "Allow" your email. Copy the Application Audience (AUD) tag and your team domain (`https://<team>.cloudflareaccess.com`) into `cloud/wrangler.jsonc` (`ACCESS_AUD`, `ACCESS_TEAM_DOMAIN`, and your email in `ACCESS_ADMINS`). None of these are secrets.
- **Design rules** written down in [DESIGN-RULES.md](DESIGN-RULES.md) (owner's request): headings in the home hero's Cinzel style, body text 18px everywhere.
- **Home page as a story** (owner's request): chapters of what really happened, no invented stats or dates.
- **Preview pile layout**: labels stacked in columns beside the player, with a stacked-rows switch, built with our own code and art.

### Open
1. **"Account sync is coming" on the About page.** Plan 0.6 says no "coming soon" sync promises unless you ask; you asked for this text earlier. Keep it or remove it? It's still there, plus the FAQ "Can I sync filters to my Path of Exile account?".
2. **Fontin** for labels: check the font's license for web embedding; switch only if it allows it.
3. **Price data source:** decided by the owner (2026-12-09): poe.ninja again for now, server-side only (the Worker fetches once every PRICE_UPDATE_HOURS, default 24; players never contact it). After a fetch, filters are rebuilt only at the strictnesses where an item crossed a tier line, and a filter is only written when its text changed, to stay well inside the Workers Free plan. Currency, omens, essences, runes, soul cores and fragments in the site's own filters follow live prices by default (economy "base" keeps them fixed); prices may raise an item freely but lower it one tier at most and never into a tier a stricter filter hides. Uniques are never re-sorted by price. The plan is to move to GGG's own Currency Exchange data (web.poecdn.com/api/currency-exchange/poe2, public, no login needed) once GGG approves the developer application; only cloud/src/prices/ninja.ts would change. Earlier (2026-12-07) prices had been removed.
4. **Playwright:** OK to install browsers for end-to-end and visual tests?
5. **Data model differences vs plan section 11** (working code kept):
   - Owners: `publishers` now exists (Phase 4 brought forward); each publisher is also a `users` row, so `filters.owner_uuid` covers publishers and the parked GGG accounts.
   - R2 layout is `filters/{id}/versions/{v}/filter.filter`, not content-addressed `filters/{raw_hash}.filter`. Duplicates are already refused through the `content_hashes` table, so content-addressing would only save storage. Change it?
   - Fingerprint (`cloud/src/filter/fingerprint.ts`) sorts the lines inside a rule but not the values inside a list, and doesn't normalize keyword case or store a raw hash. Phase 2 will bring it to section 5.
   - Downloads are counted in `download_days` (one row per person per day, hashed IP) rather than one aggregated count per filter per day.
6. **Queues:** the Worker already uses Cloudflare Queues (release download in parts, sync jobs, rebases). Plan section 3 says no queues unless needed: they're needed because a release has more files than one invocation may fetch. Keep?
7. **Editor:** the plan's section 9 asks for CodeMirror 6 with the preview beside it; the current editor uses a tabbed layout (your earlier direction). Add a CodeMirror "raw" mode inside it (planned "raw mode"), or replace the editor?

## Project health pass (2026-12-10)

- **Dependabot, not Renovate.** Dependabot was already set up, needs no extra app or account on
  the repository, covers npm, Cargo and GitHub Actions, groups minor/patch updates, and its
  security updates come from the same GitHub advisory data the repository already uses.
  Renovate's extras (a dependency dashboard, finer schedules, lock-file maintenance) aren't worth
  a second bot with write access for a project of this size. Revisit if the weekly pull requests
  become noisy.
- **Auto-merge is a small workflow, not GitHub's auto-merge setting.** GitHub's own auto-merge
  merges at once on a branch without required checks, which `dev` didn't have. The workflow
  (`dependabot-automerge.yml`) checks every check run itself and only merges Dependabot's
  minor/patch groups into `dev`. Majors always wait.
- **Actions are pinned to a commit**, with the version in a comment. A moved tag can't change what
  runs; Dependabot moves the pin. Three actions that have not run in this repository yet
  (upload-artifact in new places, download-artifact, SignPath's) keep their version tag until
  their first run shows the commit.
- **Pull requests don't do the optimized app build.** It took about two and a half minutes per
  system and found nothing the tests didn't. It still runs on `main`, on "Run workflow", and in
  the Release workflow before anything ships.
- **Lighthouse does not block pull requests** (2026-12-10): on GitHub's shared runners its scores swing by several points and a run can fail to record at all, which turned pull requests red for no real reason. It runs weekly and on demand (`lighthouse.yml`) and only reports. Accessibility and keyboard checks still run on every website pull request.
- **Lighthouse budgets start from today's scores** (performance minus 8 points of noise
  allowance) and only go up. Lowering one needs a line here saying why.
- **The preview's loot labels are outside the accessibility checks** (colors and the 24px target
  size): they copy how the game draws labels.
- **The updater is tested with a local feed and throwaway keys** (`scripts/updater-selftest.sh`),
  on Linux, automatically. Never with a public release. Windows and macOS get a short hand check
  with a draft release before a version ships (`RELEASE.md`).
- **Release downloads** (2026-12-10): the site, README and release notes offer `.exe`,
  `.dmg`, `.AppImage` and `.deb`. The `.rpm` is no longer built: an `.rpm` install could never
  update itself, it only showed a notice. The `.msi` is still built and attached as an
  update-only file, because apps installed from it update with it; it can go once a Windows test
  shows the `.exe` installer takes over an `.msi` install cleanly.
- **Log samples**: real Client.txt parts are committed only after `scripts/anonymize-client-log.mjs`
  and a read-through. Modeled samples are marked `modeled-` and are replaced when a real line
  for the same case is captured.
