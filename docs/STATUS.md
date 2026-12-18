# Status

> **Note (December 10, 2026):** publishing, publisher profiles, ratings, reports and top lists were retired. Mentions of them below are history. See [RETIRED-PUBLISHING.md](RETIRED-PUBLISHING.md).

> **Adaptive Filtering (December 10, 2026, Beta V6):** LootSync / Match my character became Adaptive Filtering. Start at [ADAPTIVE-FILTERING.md](ADAPTIVE-FILTERING.md); specs, review log and final report are in [adaptive-filtering/](adaptive-filtering/). Licenses changed (Apache 2.0 code, proprietary engine in `src-tauri/adaptive/` + `data/adaptive/`, CC BY 4.0 filters): [../LICENSING.md](../LICENSING.md). One changelog feeds every "what's new" surface: [CHANGELOG.md](CHANGELOG.md), `scripts/changelog.mjs`, `scripts/release.mjs`. New site pages: /adaptive, /report, /changelog (+ /changelog.xml).

> **Project health (December 10, 2026):** dependencies, signed updates, log reader tests, site speed and accessibility checks, and CI were gone through. Results and evidence: [project-health-report.md](project-health-report.md).

Branch `dev` (never `main`; `dev` replaced `website-v2` on 2026-12-08). Updated 2026-12-07. Latest commit: see `git log -1`.
Plan: [MASTER-PLAN.md](MASTER-PLAN.md) (v3). Phase 0 done, Phase 1 (preview) in progress, Phase 4 publisher keys brought forward and built.

## Stack and layout

| Part | What | Where |
|---|---|---|
| Desktop app | Tauri 2 (Rust back end, plain HTML/JS front end). Downloads the base filter into the game folder on Windows, Linux and macOS, with self-update. | `src-tauri/`, `ui/` |
| Worker (API + site) | One Cloudflare Worker: API, sign-in (parked), cron and queue jobs, and static assets. D1 for data, R2 for filter files, Queues for sync and release jobs. | `cloud/src`, `cloud/migrations`, `cloud/wrangler.jsonc` |
| Shared filter engine | Parse/serialize (lossless), recipes (changes on top of the base filter), matcher, diff, fingerprint, summaries, label look, grounds, sounds. Used by the Worker, the editor and the React site. | `cloud/src/filter`, `cloud/src/shared` |
| Website pages | React 19 + Vite + Tailwind v4 + Untitled UI (free) + React Aria. Built into `cloud/public/app`. | `web/` |
| Editor | Vanilla TypeScript (esbuild bundle), with a tabbed layout. Its Preview tab shows the shared React scene in a frame (`/embed/preview`). | `cloud/src/editor`, `cloud/public/editor.*` |
| Static pages | Only the parked dashboard and the 404 fallback; contact, privacy and terms are React pages now. | `cloud/public/*.html` |

## What works

- **One theme:** React pages and the editor share header, fonts (Inter, Cinzel; Alegreya SC for labels), colors, buttons and footer. Same tab title on every page and the app window.
- **Filter header:** `cloud/src/filter/header.ts` brands every generated filter (name, version, author, co-author, links, base MIT notice). Set in the editor where players save and export (`cloud/src/editor/views/details.ts`): the Save step, Export and import, and Rename on the Active filter card.
- **Class medallions:** `cloud/src/shared/class-emblems.ts`, editor presets, onboarding, React `ClassMedal`.

- **Preview (new, 2026-12-07):** one scene for the home page, filter pages, publish page and the editor.
  - Loot scattered over our own canvas ground (6 scenes, plus the player's own screenshot).
  - Labels pushed apart like in game, with game rarity colors when the filter doesn't set one.
  - Glowing beams rising from the drop points (temporary beams fade unless "Always show beams" is on).
  - Minimap with map icons, Hold Alt or a checkbox to show hidden items, hover card with the rule.
  - Click to hear the sound (our own synthesized chimes), Ctrl+click to see the rule.
  - The home page runs the base's real strict filter on about 40 sample drops, falling back to a hand-made pile.
- **Editor:** presets, rules, tier lists (S–F board, mods), custom rules, cosmetic, preview, changelog (what moved, version history), settings, first-visit questions, import/export, share links, game-folder saving (Chrome/Edge), Filter Output dock.
- **Publisher keys** (plan section 2, Phase A): `cloud/src/community/publishers.ts`, migration 0010. Make a profile (name, avatar, Turnstile when on), key shown once with backup file and copy, import on another browser, new key, delete profile. `/publisher` (manage), `/p/<id>` (creator page), editor › Settings › Publisher profile. The key is sent as `X-Publisher-Key` by the website and the editor (`poe2f.publisher` in localStorage).
- **Community:** publish pipeline (checks, fingerprints, near-duplicates, R2 versions, changes feed), browse, detail, charts, downloads counted once per person per day. Publishing needs a publisher key; rating and reporting need nothing (one per person: key, or hashed IP). Owners can open their filter in the editor (Publish makes a new version) and remove it.
- **Admin panel** (`/admin`): sources, import history, reports queue (dismiss, hide, take down), published filters (hide / show again), numbers (incl. publishers). Tester code + `ADMIN_TESTERS`. Signed-in view not yet checked by the owner.
- **rule updates tracking:** 30-minute cron, release stored in parts through the queue, keeps 3 releases, "what moved" between the last two.
- **Desktop app:** the base filter downloads and installs, update checks.
- **Customization:** Themes tab (`cloud/src/editor/views/themes.ts`; engine `applyGlobal` in `cloud/src/filter/recipe.ts`), endgame build preset (`applyEndgameRules` in presets.ts), group reset in Rules. Also: modules can be published (kind `module` in the publish pipeline, keeps only tiers/styles/mods/rules/global), group icons (`cloud/src/editor/group-icons.ts`), feature/medal pickers for stage and style (presets.ts `feature`, `medalRow`), Rules categories, click-to-edit in Preview, Advanced tab (`views/advanced.ts`: modules, test a file, structure), Get started cards, game mode. Gaps left: see ROADMAP.
- **Design rules:** [DESIGN-RULES.md](DESIGN-RULES.md). Home page is a story (`web/src/components/poe2/story.tsx`). Preview: pile and stacked layouts, proximity glow, strictness/style/stage switches on the home page.
- **Cloudflare Access for admin:** `cloud/src/admin/access.ts`, off until `ACCESS_TEAM_DOMAIN` + `ACCESS_AUD` are set.
- **Desktop app publisher key:** import, check, keychain (`src-tauri/src/cloud.rs`, `publisher_*` commands).
- **Tests:** 177 Worker tests (`cloud`, `npx vitest run`), 15 web tests (`web`, `npx vitest run`). Typechecks: `cloud: npm run typecheck`, `web: npx tsc -b`.

## Parked (behind `FEATURE_POE_SYNC`, off)

pathofexile.com sign-in (real and practice), account sync, the old dashboard flow. Code and tests kept; `/oauth/*` and `/demo/*` return 404 and every button and text is hidden. See [FUTURE-GGG.md](FUTURE-GGG.md).

**What an "account" is today:** a `users` row. Either a publisher (`pub_…`, status `publisher`, made with a publisher key) or a parked GGG account (keyed by the GGG `account_uuid`, made by GGG OAuth or the practice sign-in). Published filters belong to a `users` row; ratings and reports to a rater (publisher, account or hashed IP). See [DECISIONS.md](DECISIONS.md).

## In progress / not built

- Preview "done means" (section 7.4): side-by-side screenshots against an in-game shot (needs an in-game screenshot from the owner), real-phone check (headless Chrome can't go below ~500px), desktop app use.
- Turnstile keys and Cloudflare Access settings (the owner sets them; off until then), canonical hash per section 5, content-addressed R2.
- Desktop app: filter browser, follow + ETag updates, what-changed diff, preview, publisher key import.
- Builder simple/raw modes, compare mode, CodeMirror editor, build importers (Phase 5), game-data package.
- Playwright (waiting for the owner's OK), price data (the owner to choose a source).

## Broken / known issues

- `release.yml`: three actions are pinned by tag, not commit (upload-artifact, download-artifact, SignPath).
- URL sources added in the admin panel are stored but can't be used as editor bases yet.
- The editor's old preview CSS (`.lp-*` in `editor.css`) is now unused and can be removed.
