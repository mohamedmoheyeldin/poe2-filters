# Test matrix

What is tested, where, and how to run it.

| Area | Test | Run |
|---|---|---|
| Engine: pack validity, stages and areas, bad packs refused | `src-tauri/adaptive/src/pack.rs` (unit) | `cd src-tauri/adaptive && cargo test` |
| Engine: log parsing, state, decisions (13 simulations incl. a real log) | `src-tauri/adaptive/tests/sim.rs` | same |
| Engine: every look × every intensity step × class strength produces a valid filter and keeps valuables | `full_matrix_is_safe_on_every_look` | same |
| App: settings migration from LootSync, gate before first write, file naming, pack signature (accept and refuse) | `src-tauri/src/adaptive.rs` tests | `cd src-tauri && cargo test` |
| App: older settings files still load | `src-tauri/src/filters.rs` | same |
| App on Windows, macOS, Linux | `.github/workflows/ci.yml`, "App tests on" (runs on pull requests that touch the app; by hand: `gh api -X POST repos/<repo>/actions/workflows/ci.yml/dispatches -f ref=<branch>`) | CI |
| Site: the layer on a real look is still a valid filter for the site's validator | `cloud/test/adaptive-layer.test.ts` | `cd cloud && npx vitest run` |
| Site: report route | `cloud/test/reports.test.ts` | same |
| Site: feed, What's new source, redirects, /licensing | `cloud/test/changelog-feed.test.ts` | same |
| Site: filter notice (CC BY 4.0), guard tests for the retired source | `template.test.ts`, `filter-engine.test.ts`, `listed.test.ts` and others | same |
| Site pages type-check and build; every page is prerendered and listed | `cd web && npx tsc -b`, `node cloud/scripts/build-editor.mjs` | CI (ci.yml) |
| Changelog format; pull request adds an entry | `node scripts/changelog.mjs check [--base <ref>]` | CI |
| Data pack format and version bump | `node scripts/adaptive-pack.mjs check [--base <ref>]` | CI |
| Versions agree (changelog, app, site) | `node scripts/check-versions.mjs` | CI |
| US English | `node scripts/us-english.mjs` | CI |

By hand before a release (needs the game): turn Adaptive Filtering on, confirm the popup, level a
character once, enter a new area, see the Reload Alert, press Reload in Options → Game → Item
Filter, check Why Hidden matches what the game shows; switch characters; turn it off and see the
file removed. In Borderless and in exclusive Fullscreen.
