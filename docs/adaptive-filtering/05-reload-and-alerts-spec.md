# 05 · Reload and the Reload Alert

## Fact

PoE2 does not reload a changed filter file (tested 2026-12-09). The player reloads:
**Options → Game → Item Filter → Reload** (the button next to the filter dropdown). These words come from the data
pack (`texts.reload_path`) so a renamed tab on 1.0 can be fixed without an app update. **Confirm in game on Dec 11.**

## The stable file

- One file per chosen filter: `<Look> Auto.filter` (kept from LootSync so nobody has to pick a new file).
- Per-character filters (2026-12-10): a character can have its own look (Characters section; stored in the app's `adaptive.json` as `looks`, never uploaded). Each look in use has its own `<Look> Auto.filter`; the current one is the top-level record in memory, the rest live in `others` and are rebuilt quietly by `refresh_others` (newer look revision, changed sound choices, file deleted) with the decision last made for their character. `prune` removes files of looks nobody uses anymore, only while the current file is in place. When the active character's file differs from the one before, the Reload Alert says which file to choose in the game; the app never chooses it (RULE 2).
  The name never changes for a level, class or intensity change.
- First setup tells the player to pick that file once in the dropdown.
- Write = temp file in the same folder, flush, rename over the target. Before each overwrite the previous content is
  copied to `<app data>/adaptive-backups/` (last 5). A failed write leaves the old file intact.
- Turning Adaptive off, choosing another filter, or "Remove everything" removes only the files Adaptive wrote
  (tracked list). The player's other filters are never touched. The in-game selection then points at a missing file,
  so the off message says which filter to pick instead.
- Suggest-only mode is removed (DECISIONS.md 2026-12-10): one mode, one file.

## Write gating (RULE 4)

`AdaptiveSettings.confirmed` is false until the player has (1) made their choices and (2) pressed "I understand" in
the "How Adaptive Filtering works" popup. While false the watcher may read the log and compute previews, but
`write()` returns `Gated` and nothing is created. Later setting changes are edited as a **draft** in the window, shown
as a preview (status line + Why Hidden), and only saved and written on **Apply**.

## Reload Alert

Triggered only when the file content changed. Text: **"Your filter was updated — Options → Game → Item Filter → Reload"**
plus one line (e.g. "Now Balanced for early maps · Witch → Blood Mage").

| Layer | Default | Setting |
|---|---|---|
| Corner alert (always-on-top, never focused, click-through, 8 s) | on | on/off, corner (4), seconds |
| Sound cue | on | on/off, volume |
| Tray badge (tooltip + menu line "Reload needed") | on | on/off; cleared by "I reloaded" or the next alert |
| OS notification | on | on/off |
| In-window banner | always | — |

- **Batching:** changes inside the cooldown collapse into one alert with the final state.
- **Hold until town:** optional (off by default). Non-urgent changes (same character) are written and announced when
  the next town or hideout area is entered. Character switches are always immediate.
- **Test alert** button fires every enabled layer with sample text.
- **Limits:** exclusive fullscreen, Steam Deck Game Mode (gamescope) and some Wayland desktops can't show the corner
  alert; the app says so and recommends Windowed Fullscreen. Sound, tray and notification still work.
- **Accessibility:** 16 px minimum text, 7:1 contrast on the alert, no flashing; sound optional.
