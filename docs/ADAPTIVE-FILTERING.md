# Adaptive Filtering (Beta)

One filter that adapts as you play. It replaces "Match my character" and LootSync. For PC players,
in the desktop app. Off unless the player turns it on.

Names, used exactly like this everywhere: **Adaptive Filtering** (short label "Adaptive"),
**Level Awareness**, **Class Awareness**, **Adaptive Intensity**, **Always Show Valuables**,
**Why Hidden**, **Reload Alert**.

## Where everything is

| What | Where | License |
|---|---|---|
| Engine: log reading, per-character state, the decision (Level Awareness + Class Awareness together), the filter layer, "Would this show?" | `src-tauri/adaptive/` (crate `poe2filters-adaptive`) | proprietary |
| Data pack: stages, class and ascendancy profiles, texts, log patterns | `data/adaptive/pack.json` | proprietary |
| App glue: settings, migration from LootSync, data pack download and check, gated writes with backup, Reload Alert layers, diagnostics | `src-tauri/src/adaptive.rs` | Apache 2.0 |
| App screens | `ui/index.html` (`#adaptive-panel`, dialogs), `ui/adaptive.js`, `ui/alert.*` (corner alert window) | Apache 2.0 |
| Website | `/adaptive` (`web/src/pages/adaptive.tsx`, `web/src/i18n/adaptive.ts`), `/report`, `/changelog` | Apache 2.0 |
| Data pack on the site | `/data/adaptive/latest.json` + `pack.json`, written by `scripts/adaptive-pack.mjs build` during the site build | proprietary |
| Specs and research | [docs/adaptive-filtering/](adaptive-filtering/) (00 to 13) | |

## The rules it lives by

1. **Local log only.** Class, level and area come from the game's own log file (`Client.txt`), read
   read-only and shared, only while the feature is on. No account, no API, no build import, no
   memory reading, no screen reading. Per-character state stays on the PC.
2. **Never touches the game.** No keys, clicks or chat commands, no automatic reload. The app writes
   only its own filter file in the player's filter folder (atomic write, one backup kept). The
   player presses Reload in the game's options. Compliance table:
   [adaptive-filtering/compliance-checklist.md](adaptive-filtering/compliance-checklist.md).
3. **Nothing is written before the player confirms.** Setup is a draft until "How Adaptive Filtering
   works" is confirmed; later changes are previewed and applied with Apply. Settings carried over
   from LootSync also wait for one confirmation.
4. **Only poe2filters.com's own filters** are the base. The layer is added on top of the look's own
   rules and is marked in the file with comments (`# Adaptive Filtering: ...`, `# Layer: ...`).

## How a decision is made (short)

Log lines become events (area entered, level-up with name and class). The engine keeps a state per
character, decides one strictness (Level Awareness, with hysteresis so it doesn't flip back and
forth) and one class strength (Class Awareness: dim before hide, guarded while the character is
uncertain), and returns the status line, the reasons (Why Hidden) and the layer to write. Adaptive
Intensity is one slider that moves both; Custom splits them. Always Show Valuables keeps currency,
uniques, rares, jewelry, gems and anything worth trading visible at every setting. The numbers live
in the data pack, not in this document, and are never shown publicly.

## Data packs

`data/adaptive/pack.json` is bundled in the app and also published by the site build, signed with
the same key as app updates (`TAURI_SIGNING_PRIVATE_KEY` in the deploy job). The app downloads
`/data/adaptive/latest.json`, checks size, SHA-256 and signature, validates the pack, and falls back
to the last good pack or the bundled one. The data version is shown in the app. To change it:

```sh
# edit data/adaptive/pack.json, then
node scripts/adaptive-pack.mjs bump      # new version (date-based)
node scripts/adaptive-pack.mjs check     # same check CI runs
cd src-tauri/adaptive && cargo test      # the simulations must still pass
# add a [Data] entry to docs/CHANGELOG.md; merging to main publishes it with the site
```

If the deploy job has no signing key, the pack is published unsigned and apps keep their bundled
pack (they refuse unsigned ones).

## After a game patch

1. Read the patch notes for new classes, ascendancies, weapon types, acts and area levels.
2. Update `data/adaptive/pack.json` (profiles, stages, names), bump, check, run the engine tests.
3. Start the game once, level a character, and check the log lines still match
   (`docs/adaptive-filtering/research/poe2-1.0-facts.md` lists what is unverified).
4. Changelog entry tagged `[Data]`, merge, deploy. Apps pick the pack up on their next check.

## Known limits

See [adaptive-filtering/13-final-report.md](adaptive-filtering/13-final-report.md): a new character
is unknown until its first level-up; exclusive fullscreen hides the corner alert; non-English game
clients and the ascendancy in the level-up line are unverified; console can't use it.
