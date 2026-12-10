# Match my character (desktop app)

An opt-in setting in the desktop app (Settings > Match my character) that follows the player's
character and picks the poe2filters.com filter that fits: the class version of the chosen look, and
a stricter filter once the character moves from the campaign into maps.

Status: in dev (2026-12-09), off by default. Still open: the real PoE2 level-up line (below).

## Modes

| Mode | What happens |
| --- | --- |
| Off (default) | Nothing runs. The game's log is not opened or read. |
| Tell me when to switch | A notification names the filter that fits now. That filter is already in the game's filter folder under its own name ("Emberforge Strict (Monk)"), ready to pick in Options > Game > Item Filter. Only one such file at a time; the one before it is removed. |
| Switch automatically | The player picks the filter named after theirs with "Auto" ("Frostbound Auto") once in game. The app rewrites that one file when the class or the area level calls for another filter, so the name never changes. |

Turning it off (or switching between the two modes) removes the files it wrote. "Remove everything" does too.

Works with any filter: a poe2filters.com look, NeverSink's own filter in any of his color styles, a filter listed on the site (`filter:<id>`) or the player's own editor filter (`code:<share code>`). Listed and editor filters keep their own rules and only change strictness; a filter uploaded as a file has no recipe and is refused (409). Website: headline section on / and /desktop (web/src/components/poe2/auto-switch.tsx, words in web/src/i18n/auto-switch.ts, six languages). No "only tool" claim: Exile Advisor also picks NeverSink's strictness by level.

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

- Hideouts always say area level 65 and towns sit above their act's areas (`G3_town` 44 next to
  `G3_7` 40), so both are ignored for strictness. Act areas look like `G3_7`.
- 2026-12-09 Act 3 session: no "is now level" or class lines at all (and no level was gained), so
  the level-up line is still unconfirmed. Until it shows up the player can pick the class in the app.
- A level-up line is a system line (`] : Name (...)`). Chat lines start with `#`, `@From`, `$`, `%`, `&`
  or a name, so typing the same words in chat can't fake one.
- The class in brackets becomes the ascendancy after ascending; the app maps it back to the class.
- Party members may level up too; the "Character" choice pins one name.

## What it never does

It never sends input to the game: no keys, clicks or chat commands (against GGG's terms). It only
reads the log and writes its own filter files.

## Can it be fully automatic?

No, not within GGG's rules. Tested on Eldin's PC on 2026-12-09 with
`C:\Projects\poe2-reload-test.ps1` (copy in project files, auto-match/reload-test.ps1), which
rewrote a selected test filter red > blue > green:

- The game did NOT pick up the changed file by itself, and not after an area change either.
- The reload button next to the filter in Options > Game > Item Filter did load it.
- `/itemfilter <name>` in chat did not.

So "Switch automatically" writes the right filter and the notification asks for one click on
reload (`RELOAD_HINT` in src-tauri/src/matcher.rs); the next login loads it too. Pressing that
button for the player would mean sending input to the game, which the app never does.

## Code

- App: `src-tauri/src/matcher.rs` (log tail, parser, target, writing, watcher thread),
  `Settings.auto_match` in filters.rs, commands `match_view`, `match_save`, `match_looks`,
  `match_pick_log` in main.rs, panel `#match-panel` in ui/index.html + `setupMatch()` in ui/app.js.
- Site: `GET /api/main-filter?look=&level=&cls=` (the finished file for one main filter, same build
  as /filters) and `GET /api/main-looks` in cloud/src/routes/api.ts; test in cloud/test/desktop-app.test.ts.
  Both use filter/mains.ts. x-filter-rev for poe2filters.com looks is `own-<version>:<hash>`.
- Memory: `match.json` in the app's data folder (last filter written, its revision, files written).

## Auto strictness on the site (2026-12-09)

Strictness is "Auto" by default on /filters and is a choice in the editor (`prefs.auto` in the recipe). A filter is then named
"<Look> Auto". Links copied with Auto end in `&auto=1`: pasted in the app, they turn Match my character on for that filter
(Switch mode unless a mode is already on), and the app says so. A file downloaded or saved without the app holds one
strictness and is named after it. Settings has "Show me the reload notification" to see the notification once.

## LootSync: the feature's public name (2026-12-09)

Players see this feature as "LootSync" everywhere: the page /lootsync (translated, in the menu, linked from
the home page, /filters, /desktop and the guide's FAQ), the app's Settings panel and the card on the app's Filters page.
"Match my character" remains only in code names (matcher.rs, match_* commands). When a Switch file changes, the app's
window also shows the reload message (Status.reload_at) for players whose notifications are off.

## Level-up line confirmed (2026-12-09, real install)

A new Sorceress reaching level 2 wrote: `[INFO Client 31484] : <name> (Sorceress) is now level 2`. Same format as PoE1, so
the parser was right. Nothing names the character or class at login or on entering an area: a character is unknown until its
first level-up in the part of the log the app reads (the last 1 MB at start). "[SCENE] Set Source" also fires for menus
("Act 1", "(unknown)"), so areas come from "Generating level" lines only. Links copied with LootSync from a plain site look
carry `&look=<id>&cls=<class>`: empty class means "from the game", `all` means every class.

## Class and strictness are separate choices (2026-12-10)

Each one follows the game or stays fixed, in any combination.

| Choice | Site link | App setting `class` | What the app asks the site for |
| --- | --- | --- | --- |
| Class: LootSync (Auto) | `cls=` left out (or `cls=auto`) | `auto` | the class last seen in a level-up line; Any class until one is seen |
| Class: Any class | `cls=all` | `all` | no class |
| Class: one class | `cls=Monk` | `Monk` | that class |
| Strictness: LootSync (Auto) | `auto=1` | campaign and maps strictness | level by area level |
| Strictness: fixed | `level=N` | both strictnesses set to N | always N |

- A player's own filter (`filter:`/`code:`) keeps the class it was made with unless the app's
  class is set to Auto or a class; then `/api/main-filter` gets `&cls=` and rebuilds the class
  rules for it. NeverSink's filter has no class versions.
- The class is only in the level-up line, read with the game in English. In another game
  language the line may differ (unchecked); then the class stays Any class.
- Tests: `cloud/test/class-filters.test.ts` scans every look for two classes at the campaign and
  maps strictness; `cloud/test/desktop-app.test.ts` covers `cls` on shared filters;
  `matcher.rs` tests cover the app's choice. The App workflow runs them on Windows, macOS and
  Linux (start it by hand for a branch without a PR).

## Where it lives in the app (2026-12-10)

LootSync is at the top of the app's Filters page, with three choices:

- **Off**: nothing is read.
- **LootSync (Auto)**: the player picks the filter and, if they like, the class. Both strictnesses,
  where maps start and the character are the app's own values (`MATCH_AUTO` in `ui/app.js`) and
  are not shown. Picking it resets them.
- **Manual**: every setting is open, including "Only tell me" (the app's `suggest` mode).

Auto and Manual are both the `switch` mode underneath; which one shows is kept in the window
(`localStorage` `p2f.matchManual`). The app shows one plain sentence about what the filter holds
now, with no character name or area level.
