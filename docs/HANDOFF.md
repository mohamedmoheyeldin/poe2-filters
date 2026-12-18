# Handoff: if you are a new session, start here

> **Note (December 10, 2026):** publishing, publisher profiles, ratings, reports and top lists were retired. Mentions of them below are history. See [RETIRED-PUBLISHING.md](RETIRED-PUBLISHING.md).

1. Read this file, then [STATUS.md](STATUS.md), then the current phase in [ROADMAP.md](ROADMAP.md). The plan is [MASTER-PLAN.md](MASTER-PLAN.md).
2. Work on a `feature/<short-name>` branch made from `dev` and open the pull request against `dev`. Never commit, merge or push to `main` (only the owner promotes `dev` to `main`, which deploys). Never deploy.
3. Run the tests before and after changes (below). Update STATUS, ROADMAP, DECISIONS and CHANGELOG as you go.

## Adaptive Filtering (read before touching the app's main feature)

- What it is and where the code lives: [ADAPTIVE-FILTERING.md](ADAPTIVE-FILTERING.md). Never add anything that sends input to the game or reloads the filter for the player.
- `src-tauri/adaptive/` and `data/adaptive/` are proprietary: keep the header in every engine file, keep decision logic inside the crate, and keep the interface to the app small (`src-tauri/src/adaptive.rs`).
- Every pull request adds entries to `docs/CHANGELOG.md` under Unreleased (`node scripts/changelog.mjs check --base origin/dev`), then `node scripts/changelog.mjs build` regenerates `cloud/src/shared/changelog-data.ts` and `ui/whats-new.js`.
- Release: `node scripts/release.mjs "<name>" <build>` (see [adaptive-filtering/10-changelog-and-release.md](adaptive-filtering/10-changelog-and-release.md)), a `release/*` branch into main, then a sync pull request back into dev.
- Data pack change: `node scripts/adaptive-pack.mjs bump`, `check`, engine tests, a `[Data]` changelog entry.
- App screenshots on the site: `node design/app-screenshots.cjs` (mocked back end; update the mock when the UI changes).
- Checks: `cd src-tauri/adaptive && cargo test`, `cd src-tauri && cargo test`, `cd cloud && npm run typecheck && npx vitest run`, `cd web && npx tsc -b && npx vitest run`, `node scripts/us-english.mjs`, `node scripts/check-versions.mjs`.

## Checks every change must pass (project health, December 10, 2026)

- App: `cargo test --locked` in `src-tauri/` (includes the Client.txt samples: `cargo test log_fixture`; guide in `src-tauri/tests/fixtures/client-logs/README.md`).
- Website: `npm run typecheck` and `npx vitest run` in `cloud/`, `npx tsc -b` and `npx vitest run` in `web/`.
- Accessibility and keyboard (every website pull request) and Lighthouse (weekly, report only): `quality/` (its README has the commands; `node local-site.mjs` starts a local site with filters built).
- Updater: `bash scripts/updater-selftest.sh` (Linux; builds the app twice, about 10 minutes). Never test updates with a public release.
- Dependencies: Dependabot opens grouped pull requests into `dev` on Mondays; minor and patch ones merge by themselves when green. See [DEPENDENCIES.md](DEPENDENCIES.md).
- What was measured and what is still open: [project-health-report.md](project-health-report.md).

## Current task

Phase 1, preview overhaul (plan section 7). The new scene is in. Next steps, in order:

0. Owner wants the editor to offer full customization and look better: work through ROADMAP "Editor: full customization" (open items).
0. Follow [DESIGN-RULES.md](DESIGN-RULES.md) on every page. Editor tabs and the website's filters, filter, charts, about, publish and publisher pages are done, all on `cloud/public/tokens.css`. /filters also lists the base filter and starter filters by poe2filters.com (`cloud/src/community/listed.ts`, migration 0011). Screenshot the editor with `/editor?tour=0#<tab>` (skips the first-visit questions); wait ~15 s between shots or the local rate limit answers 429.
0a. Design tokens live in `design/tokens/*.tokens.json`; run `node design/build-tokens.mjs` after changing them (it writes `cloud/public/tokens.css`, `ui/tokens.css` and the list `/design` shows). The design system guide is `docs/design-system/`.
1. The owner reviews the preview at http://localhost:8788 (home page and editor › Preview) and sends an in-game screenshot for the side-by-side comparison (`docs/preview/`).
2. Phone-width pass (scene height, label scale, minimap size at 375 px).
3. Controls the plan asks for on the scene itself: strictness, style and phase switches (the editor has them in Presets; the home/filter pages don't yet).
4. Remove the unused old preview CSS (`.lp-*`) from `cloud/public/editor.css`.
5. Then Phase 2 (filter-core canonical hash per section 5, game-data) and the desktop app items.

## Commands

```
# Worker + editor (cloud/)
npm run typecheck            # Worker and editor
npx vitest run               # 177 tests, Workers runtime, mock GGG + GitHub
npx wrangler d1 migrations apply DB --local   # after adding a migration (local only)
SKIP_WEB_BUILD=1 node scripts/build-editor.mjs   # editor bundle only

# Website pages (web/)
npx tsc -b
npx vitest run               # 15 tests

# Local site on http://localhost:8788 (two background processes)
cd web && npx vite build --watch --logLevel warn
cd cloud && npm run dev:local        # wrangler dev, gate off, local D1/R2
```

## Files touched most recently

- Publisher keys: `cloud/src/community/publishers.ts`, `cloud/migrations/0010_publishers.sql`, `cloud/src/routes/api.ts` (`communityWrite`), `cloud/test/publishers.test.ts`.
- Website: `web/src/lib/publisher.ts`, `web/src/components/poe2/publisher.tsx`, `web/src/pages/publisher-me.tsx` (/publisher), `web/src/pages/publisher.tsx` (/p/<id>), publish and filter pages, admin moderation.
- Editor: `cloud/src/editor/state.ts` (sends the key), `views/settings.ts` (Publisher profile panel), `views/gallery.ts` (own filter opens as a new version).
- `web/src/components/poe2/loot-preview.tsx`: the scene (layout, beams, minimap, options).
- `web/src/styles/poe2-theme.css`: `.lp2-*` scene styles.
- `cloud/src/filter/ground.ts`: canvas grounds.
- `web/src/pages/embed-preview.tsx` + `cloud/src/editor/views/preview.ts`: the editor shows the scene in a frame (postMessage).
- `cloud/src/index.ts`, `cloud/src/util/http.ts`: `/embed/` may be framed by this site only; `FEATURE_POE_SYNC` switch.
- `web/src/lib/preview.ts`: sample loot and rarity colors; `cloud/src/filter/loot.ts`: random drops (Random loot).
- Item art (website only, display only): `cloud/src/art/icons.ts` reads GGG's public trade data daily and stores its web.poecdn.com image paths in R2 `art/icons.json` (stackable items only; uniques and bases use our drawn icons), `GET /api/icons` serves them, `web/src/lib/item-art.ts` hotlinks them from web.poecdn.com in hover cards and the editor. Never self-host them; credit "Item art © Grinding Gear Games, shown with thanks" (footer, /about#credits). See DESIGN-RULES "Art".
- /filters: `web/src/components/poe2/filters-preview.tsx` (your filter or a picked one, look picker `?skin=`), `web/src/lib/filter-build.ts` (build and download a filter in any look in the browser).

## Open questions for the owner

See [DECISIONS.md](DECISIONS.md). Most urgent: Turnstile keys (instructions there), the "Account sync is coming" text, Fontin license, price source, Playwright.
