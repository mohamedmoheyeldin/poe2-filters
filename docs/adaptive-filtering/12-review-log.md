# 12 · Review log

Self-review of the finished work against the spec (2026-12-10 05:41 and 05:43 UTC). Each
row: what was checked, how, and the result. "Fixed" means the review found something and it was
changed before release.

## Rules

| Rule | Check | Result |
|---|---|---|
| 1. Local log only | Read the engine and glue for any other input. Dependencies of both crates listed (`cargo metadata`): no memory, screen, input or network crates in the engine. The app's test `no_ggg_credentials_or_endpoints_in_the_app` still passes. | Pass |
| 1. Log opened read-only and shared, only while on | `adaptive.rs` opens the log for reading only; the watcher runs only while `on && confirmed`; test `nothing_is_written_before_setup_is_confirmed`. | Pass |
| 2. No input to the game, no automatic reload | No keyboard, mouse or window-message crate in `Cargo.toml`; the corner alert window is created unfocused and click-through and only shows text; no "reload for me" control anywhere. | Pass |
| 2. Only the app's own filter file is written | Writes go through one function: temp file then rename, one backup; file name ends in "Auto". | Pass |
| 2. Not-affiliated notice, no GGG names in new meta tags | Footer, app footer, README, LICENSING; new page descriptions say "the game" (see Open in DECISIONS for older pages). | Pass, one open point |
| 3. Research before code | `research/` and specs 00 to 11 were committed before the engine (commit `00f9a3f`). | Pass |
| 4. Nothing written before the popup is confirmed; later changes previewed | Mocked-window test: turning on makes a draft only; Apply opens the popup; OK is disabled until the experience question is answered; settings carried over from LootSync wait too. | Pass |
| 5. Changelog on every pull request | Template checkbox, `scripts/changelog.mjs check --base`, CI step (skipped for dependabot). | Pass |
| 6. Own filters only | Repository-wide search for the retired source's name: only the migration, the retired-value constant, guard tests and research notes. Guard tests pass. | Pass |

## Names and languages

| Check | Result |
|---|---|
| The seven names appear exactly as specified in the app, the site and all six languages (they are not translated). | Pass |
| "LootSync", "Auto Strictness", "Match my character" outside history, migration code and redirects | Fixed: editor preview note, presets text, README, code comments. Remaining mentions are the migration, the redirect and released changelog sections. |
| /lootsync and /auto-strictness redirect in every language (test). Old `auto_match` settings migrate (test). | Pass |
| Every new page text in en, pt, es, de, ru, ko: /adaptive, /report, home and desktop sections, nav, footer, "Latest update". | Pass |
| /changelog and /console are English only, like the changelog itself and the existing console page. | Noted |
| US English (`scripts/us-english.mjs`) | Fixed: 60 British spellings in new files (armour, defences, jewellery in prose). The pack's key `defences` became `defenses`; the engine still reads the old key. | <!-- us-english-ok -->
| Never "we" in player-facing text | Fixed in the popup wording (neutral or "I"). Recorded in DECISIONS. |
| Strictness names changed during the work (I Bonfire to VII Spark) | Fixed: pack, engine test, examples and screenshots use the new names. |

## Behavior

| Check | Result |
|---|---|
| Engine simulations (13): new player, fast leveling without flip-flop, over- and under-leveled, ascending, veteran switching characters, similar characters ask instead of guessing, party members and remade characters, Custom pins and warnings, cooldown and hold-until-town, "Would this show?", every look at every step validates, the written layer reads right. | Pass |
| A real log (two sessions from a real install, names changed) replays correctly. | Pass |
| Always Show Valuables can't be bypassed by a slider: the full matrix test checks currency, uniques, jewelry and gems on every look at every setting. | Pass |
| Data pack: wrong size, wrong hash, missing or wrong signature, invalid content are refused; a correctly signed pack is accepted (fixture signed with a throwaway key). | Pass |
| Report page: size limits, honeypot, daily limits per connection and overall, contact never in the public text, mentions and code fences neutralized (5 tests). | Pass |
| Report IP hash kept forever | Fixed: cleared after 8 days, and the privacy page says so. |
| Feed is valid Atom with escaped content; app "What's new" and /desktop/whats-new come from the same file (tests). | Pass |
| Pages in a browser (desktop and phone width): /adaptive, /report, /changelog, /console, /ko/adaptive, /de/report. No script errors, no sideways scroll. | Pass |
| App window with a mocked back end: 8 of 9 steps pass. The ninth ("back to Auto equals the saved settings") differs by design: Custom starts from the Auto values, so the two sliders keep them. | Noted |
| Site pictures of the app are from the current app (`design/app-screenshots.cjs` updated and re-run). | Fixed |

## Licensing

| Check | Result |
|---|---|
| Root LICENSE is the unmodified Apache 2.0 text (checked against the canonical file's checksum) under one top paragraph that excludes the engine folders. NOTICE has the owner's exact text. | Pass |
| Every file in `src-tauri/adaptive/` and `data/adaptive/` carries the proprietary header or sits next to the LICENSE (JSON can't hold a comment; the pack has a `_license` field). | Pass |
| No decision logic outside the engine crate. The website's examples are fixed sample outcomes written for the page. | Pass |
| Filter notice says CC BY 4.0 with the credit line; tests updated; the app's JSON-LD license is Apache 2.0. | Pass |
| `package.json` and `Cargo.toml` license fields | Fixed (were MIT). |
| Full CC BY 4.0 legal text | Linked, not copied (could not be fetched here). Recorded in DECISIONS. |

## Not verifiable from here (listed again in the final report)

Things that need the real game, a real desktop or the live site: see
[13-final-report.md](13-final-report.md), "Not verified".
