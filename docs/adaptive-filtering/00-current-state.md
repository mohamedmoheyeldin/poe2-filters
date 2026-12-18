# 00 · Current state (Phase 0)

Read on 2026-12-10 from `origin/dev` at `1cfb83f` (Beta V5 site + app 0.7.0 are live; `main` = `0141119`).
This is the map Adaptive Filtering starts from: what exists, what gets renamed, what gets extended, what goes.

## What exists today

| Area | What it is | Where |
|---|---|---|
| Log feature ("Match my character", public name LootSync) | Opt-in. Tails `Client.txt` every 3 s (last 1 MB at start), parses `Generating level N area "<id>"`, `[SCENE] Set Source [...]` and `: <Name> (<Class>) is now level N`; ascendancy → class table; towns (`*_town`) and hideouts ignored; follows one character or whoever levels up last. Modes Off / Suggest (separate file per filter + notification) / Switch (one stable file "`<Look> Auto`.filter"). Strictness = campaign level vs maps level split at area level 65. Class = auto / all / fixed. | `src-tauri/src/matcher.rs` (767 lines incl. tests) |
| How the filter is made | The app asks the site for the finished file: `GET /api/main-filter?look=&level=&cls=` (same build as /filters). Revision header `x-filter-rev` = `own-<version>:<hash>`. Works for site looks, listed filters (`filter:<id>`) and editor share codes (`code:<code>`); a file upload has no recipe and is refused (409). | `src-tauri/src/site.rs` `main_filter`, `cloud/src/routes/api.ts`, `cloud/src/filter/mains.ts` |
| Site class versions | `cls=` adds `classRules` (endgame weapons + defenses presets) to the look's recipe. | `cloud/src/filter/mains.ts`, `presets.ts` |
| Base rules (filters' own) | `cloud/src/filter/own/rules.ts` (OWN_BASE_VERSION 1.1.0) + `dictionary.ts`: 7 strictness steps (0 Soft … 6 Uber Plus Strict). Already uses `AreaLevel`, so every strictness is a leveling-to-endgame filter. Never hides mirrored / twice-corrupted / enchanted / Vaal uniques; unknown items always show with an alert. | `cloud/src/filter/own/` |
| Looks (styles) | 305 looks drawn over the base rules. | `cloud/src/filter/look.ts`, `looks-more.ts`, `template.ts`, `style.ts` |
| App settings | `settings.json` in the data dir, `Settings.auto_match: MatchSettings`; memory `match.json`. UI state `localStorage p2f.matchManual`, values `MATCH_AUTO` in `ui/app.js`. | `src-tauri/src/filters.rs`, `ui/app.js` (`setupMatch`, `renderMatch`, `saveMatch`) , `ui/index.html` `#match-panel` |
| App commands | `match_view`, `match_save`, `match_test_notice`, `match_looks`, `match_pick_log` | `src-tauri/src/main.rs` |
| Notifications | `crate::notify` (notify-rust), plus a reload message inside the window (`Status.reload_at`). The owner's PC has Windows toasts off, so toasts alone are not enough. | `main.rs`, `matcher.rs` |
| Tray | Closing keeps the app in the tray; background checker in-process; `--background` at login. | `main.rs` |
| Website feature page | `/lootsync` (6 languages), `/auto-strictness` redirects to it; home + /desktop section `auto-switch.tsx`; class section `lootsync-class.ts`; FAQ entries in `cloud/src/shared/guide.ts`; SEO in `cloud/src/seo.ts`, `cloud/src/shared/i18n.ts`. | `web/src/pages/lootsync.tsx`, `web/src/i18n/lootsync*.ts`, `auto-switch.ts` |
| Changelog | `docs/CHANGELOG.md` (dated player-facing sections, no versions) and `cloud/src/shared/app-releases.ts` (app releases, drives `/desktop/whats-new`). | |
| Release | `docs/RELEASE.md`; pushing `main` deploys (`.github/workflows/ci.yml`); tag `v*` builds signed installers + `latest.json` (`release.yml`, Tauri updater, minisign). Release names "Beta Vn" only (`scripts/check-versions.mjs`). Lesson: merging a PR whose head is `dev` deletes `dev`; use `release/*`. | |
| Contact / issues | `contact@poe2filters.com` (Cloudflare Email Routing), `/contact` page, `.github/ISSUE_TEMPLATE/{bug_report,feature_request,config}.yml`, `SECURITY.md`. Turnstile helper `turnstileOk` (on when `TURNSTILE_SECRET` is set). `send_email` binding `ALERT_EMAIL` for usage alerts. | `cloud/src/community/publishers.ts`, `cloud/wrangler.jsonc` |
| Console | `/console` guide + guide FAQ: download, upload to the account, pick it on PS/Xbox. | `web/src/pages/console*`, `cloud/src/shared/guide.ts` |
| License | MIT (`LICENSE`), every generated filter carries an MIT notice (`cloud/src/filter/header.ts`). | |

## Rename map (Phase 4/5)

| Today | Becomes |
|---|---|
| LootSync, Match my character, Auto Strictness, auto-switch | **Adaptive Filtering** (short label **Adaptive**, tagged **Beta**) |
| `/lootsync`, `/auto-strictness` | `/adaptive` (both old URLs redirect, in every language prefix) |
| `src-tauri/src/matcher.rs` | `src-tauri/src/adaptive.rs` (app glue, Apache) + crate `src-tauri/adaptive/` (engine, proprietary) |
| `Settings.auto_match` / `MatchSettings` | `Settings.adaptive` / `AdaptiveSettings` (serde alias `auto_match` reads old files) |
| `match_*` commands, `#match-*` ids, `p2f.matchManual`, `MATCH_AUTO` | `adaptive_*`, `#adaptive-*`, migrated once |
| `match.json` | `adaptive.json` (read once from `match.json`) |
| `web/src/pages/lootsync.tsx`, `i18n/lootsync*.ts`, `auto-switch.*` | `adaptive.tsx`, `i18n/adaptive*.ts`, `adaptive-home.*` |
| "Strictness: LootSync (Auto)" on the site | "Strictness: Adaptive (Auto)" (`auto=1` links keep working) |
| `docs/MATCH-MY-CHARACTER.md` | `docs/ADAPTIVE-FILTERING.md` (old file becomes a pointer) |

## What gets extended

- Strictness: the two-value campaign/maps switch becomes Level Awareness (six phases, character-level offset, hysteresis, cooldown).
- Class: "use the class version of a look" becomes Class Awareness (attribute-based dim/hide layer computed on the PC, ascendancy tightening, capped by progression).
- One file: the Switch file becomes the Adaptive file; a layer of commented blocks is inserted on top of the look's own rules.
- Per-character memory, switch detection, Why Hidden, Reload Alert layers, write gating, data packs.

## What gets removed

- The "Tell me when to switch" (Suggest) mode: it wrote a second file per filter and only suggested. Folded into Adaptive (see DECISIONS.md, 2026-12-10). Its users are migrated to Adaptive and asked to confirm once before anything is written.
- The separate maps-level / campaign-level / maps-from controls (replaced by Adaptive Intensity and Custom sliders; old values migrate to the nearest intensity).

## Where every filter comes from (RULE 6)

Every poe2filters.com filter is built from `cloud/src/filter/own/` rules and dictionary and a look from `look.ts`/`looks-more.ts`, all written for this project. Player-shared filters belong to their publishers. NeverSink was removed in PR 128; what remains is listed in [11-licensing.md](11-licensing.md#rule-6-audit).
