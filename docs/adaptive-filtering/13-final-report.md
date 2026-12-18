# 13 · Final report

Adaptive Filtering (Beta), release **Beta V6** (app build 0.8.0), 2026-12-10.

## What was built

- **Adaptive Filtering** replaces LootSync / Match my character in the desktop app: Level Awareness,
  Class Awareness (class, then ascendancy), Adaptive Intensity (one slider, or Custom), Always Show
  Valuables, Why Hidden (reasons, "show this again", "Would this show?", change history, comments
  in the written filter) and the Reload Alert (corner alert, sound, tray dot, notification, batching,
  hold until town, Test alert).
- Setup writes nothing until "How Adaptive Filtering works" is confirmed; later changes are
  previewed, then applied. LootSync settings carry over and wait for one confirmation.
- One engine (`src-tauri/adaptive/`) and one data pack (`data/adaptive/`), signed and updated
  through the website like app updates, with fallback to the built-in pack.
- Website: /adaptive (How Adaptive Filtering works, six languages, old addresses redirect), /report
  (bug reports and feedback, six languages), /changelog with an Atom feed, a "Latest update" link on
  the home page, console section, privacy notes, footer line.
- One changelog for everything, with a CI check on every pull request and a release script.
- Licenses: Apache 2.0 + NOTICE (code), proprietary (engine and data packs), CC BY 4.0 (filters).

## Checks run before release

| Check | Result |
|---|---|
| Engine tests (6 unit, 13 simulations) | pass |
| App tests (20) | pass |
| Worker tests (283 in 48 files), Worker and editor type-check | pass |
| Website type-check, unit tests (18), full build with prerender (291 pages) | pass |
| Changelog check, data pack check, versions check, US English | pass |
| Release script dry run | pass |
| Pages opened in a browser at desktop and phone width | no errors |
| App window against a mocked back end | 8 of 9 steps; the ninth differs by design (see 12-review-log.md) |
| App build and tests on Windows, macOS and Linux | CI on the pull request (see "Release" below) |

## Not verified (needs the real game, a real desktop or the live site)

1. **In-game run on PoE2 1.0.** 1.0 launches December 11; everything about 1.0 (Acts 5 and 6 area
   levels, the new weapon classes, the Options tab and button names) comes from public material and
   the 0.x client. The data pack can correct all of it without an app update.
2. **Ascendancy in the level-up line.** Confirmed format: `<name> (<Class>) is now level <N>`.
   Whether an ascended character shows the ascendancy there is unconfirmed; the engine accepts both.
3. **Non-English game clients.** The level-up line may be translated; the patterns live in the
   data pack. Until confirmed, a non-English client may only get Level Awareness from areas.
4. **A new character is unknown until its first level-up** in the part of the log the app reads.
   Until then the filter stays relaxed and the app offers a picker. This is a limit of the log.
5. **Corner alert over the game**: works over Borderless and windowed modes by design; exclusive
   Fullscreen covers every other window (documented; sound, tray dot and notification remain).
   macOS full-screen Spaces and Linux compositors differ and were not tried on real machines.
6. **Alert sound** is played by the alert window (WebAudio); autoplay rules of the system web view
   were not tried on all three systems.
7. **Data pack signing in the deploy job**: the job now passes the signing secrets to the build. If
   they aren't readable there, the pack is published unsigned and apps keep the built-in pack
   (safe, but no remote updates until fixed). To be confirmed on the first deploy.
8. **/report delivery**: reports are always stored. They become GitHub issues only after the
   optional `REPORTS_GITHUB_TOKEN` secret is set; Turnstile is used when its keys are set.
9. **The live site** can't be reached from the build environment; live checks are done from
   The owner's PC.

## Decisions made on the way

See [../DECISIONS.md](../DECISIONS.md), 2026-12-10: Suggest mode removed, class versions replaced by
the layer, neutral wording instead of "we", "Maximum" as the fifth step, no reload helper of any
kind, how reports are stored, CC BY text linked, demo video slot hidden.

## Licensing notes

- **A lawyer should review** the proprietary engine license, the Apache top paragraph and the CC BY
  notice before relying on them.
- Earlier versions (up to Beta V5) stay MIT; the MIT text is kept in `docs/licenses/`.
- **Contributors in the history:** Mohamed Moheyeldin (owner), Claude (AI assistant working on the
  owner's instructions; no separate rights claimed), dependabot (version bumps). No outside human
  contributor and no merged pull request from an outside account, so no one else's consent is
  needed for the license change.
- **Other people's code or ideas:** libraries, fonts and color themes are in
  `THIRD_PARTY_NOTICES.md`. Untitled UI components are copied into `web/src/components` (MIT).
  Derived ideas, not code: the editor layout and pile preview were modeled on another filter site's
  layout; filter files keep the common `$type`/`$tier` tag convention. Nothing from the retired
  filter source remains (RULE 6 audit in [11-licensing.md](11-licensing.md)).

## Keeping it current after each game patch

Steps are in [../ADAPTIVE-FILTERING.md](../ADAPTIVE-FILTERING.md) ("After a game patch"): update
`data/adaptive/pack.json`, bump, check, run the simulations, add a `[Data]` changelog entry, merge.
No app release is needed for data-only changes.

## For the owner to do

1. Lawyer review of the licenses.
2. Optional: set `REPORTS_GITHUB_TOKEN` (see `docs/SECRETS.md`) so reports become GitHub issues.
3. Play one session on 1.0 with Adaptive Filtering on and report anything off (points 1 to 6 above).
4. Record a short demo video and switch on the slot on /adaptive (`DEMO_VIDEO`).

## Release

- **Version:** Beta V6, app build 0.8.0, data pack 2026.12.10-1.
- **Pull requests:** [138](https://github.com/mohamedmoheyeldin/poe2-filters/pull/138) into `dev` (merged by the owner), [140](https://github.com/mohamedmoheyeldin/poe2-filters/pull/140) `release/adaptive-filtering` into `main` (merge commit `d4970c6`, every check green on Windows, macOS and Linux), [141](https://github.com/mohamedmoheyeldin/poe2-filters/pull/141) sync back into `dev`.
- **Changelog:** https://poe2filters.com/changelog#beta-v6 (feed: /changelog.xml).
- **Website:** deployed from `main` on 2026-12-10 07:15 UTC; migrations 0016 and 0017 applied; the deploy job published the data pack **signed** (point 7 above is confirmed for signing).
- **App:** the tag `v0.8.0` is pushed from the owner's PC after his OK; the Release workflow then builds and publishes the signed installers.
- **Still to confirm on the live site and in the released app:** pages open, old addresses redirect, and the released app downloads and accepts the data pack.
