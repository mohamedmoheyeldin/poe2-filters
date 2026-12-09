# Match my character (desktop app)

An opt-in setting in the desktop app (Settings > Match my character) that follows the player's
character and picks the poe2filters.com filter that fits: the class version of the chosen look, and
a stricter filter once the character moves from the campaign into maps.

Status: in dev (2026-12-09), off by default. Still open: Eldin's in-game reload test and the real PoE2 level-up line (below).

## Modes

| Mode | What happens |
| --- | --- |
| Off (default) | Nothing runs. The game's log is not opened or read. |
| Tell me when to switch | A notification names the filter that fits now. That filter is already in the game's filter folder under its own name ("Emberforge Strict (Monk)"), ready to pick in Options > Game > Item Filter. Only one such file at a time; the one before it is removed. |
| Switch automatically | The player picks "poe2filters Match My Character" once in game. The app rewrites that one file when the class or the area level calls for another filter, so the name never changes. |

Turning it off (or switching between the two modes) removes the files it wrote. "Remove everything" does too.

Choices: look (any poe2filters.com look, or NeverSink's own filter), class (from the game, every
class, or a fixed class), strictness in the campaign and in maps, the area level where maps start
(65), and which character to follow (whoever levels up, or one name, for parties).

## What it reads

Path of Exile 2's own log, `Client.txt` in the game's `logs` folder (Steam:
`steamapps/common/Path of Exile 2/logs`, standalone: `Grinding Gear Games/Path of Exile 2/logs`).
Found by itself in every Steam library and the usual standalone folders; the player can choose it.
Read like `tail -f`: from where it left off, every 3 seconds, only while the feature is on.

Lines it uses (checked on Eldin's PC, 2026-12-09):

```
[DEBUG Client 25088] Generating level 65 area "HideoutVampireManor" with seed 1   area level + area id
[INFO Client 25088] [SCENE] Set Source [Bloodreaver Manor Hideout]               area name
[INFO Client 1] : Eldin (Invoker) is now level 34                                level-up (PoE1 format; to confirm in PoE2)
```

- Hideouts always say area level 65, so they're ignored for strictness.
- A level-up line is a system line (`] : Name (...)`). Chat lines start with `#`, `@From`, `$`, `%`, `&`
  or a name, so typing the same words in chat can't fake one.
- The class in brackets becomes the ascendancy after ascending; the app maps it back to the class.
- Party members may level up too; the "Character" choice pins one name.

## What it never does

It never sends input to the game: no keys, clicks or chat commands (against GGG's terms). It only
reads the log and writes its own filter files.

## Can it be fully automatic?

Open question, answered by `C:\Projects\poe2-reload-test.ps1` on Eldin's PC (also in project
files, auto-match/reload-test.ps1). The script rewrites a test filter red > blue > green and asks
which step made the game show the change: by itself, after an area change, after the reload button,
after picking the filter again, or `/itemfilter`. The Switch notice (`RELOAD_HINT` in
src-tauri/src/matcher.rs) gets reworded once the answer is in.

## Code

- App: `src-tauri/src/matcher.rs` (log tail, parser, target, writing, watcher thread),
  `Settings.auto_match` in filters.rs, commands `match_view`, `match_save`, `match_looks`,
  `match_pick_log` in main.rs, panel `#match-panel` in ui/index.html + `setupMatch()` in ui/app.js.
- Site: `GET /api/main-filter?look=&level=&cls=` (the finished file for one main filter, same build
  as /filters) and `GET /api/main-looks` in cloud/src/routes/api.ts; test in cloud/test/desktop-app.test.ts.
  Both use filter/mains.ts. x-filter-rev for poe2filters.com looks is `own-<version>:<hash>`.
- Memory: `match.json` in the app's data folder (last filter written, its revision, files written).
