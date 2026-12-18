# The game log (research 1C)

Real samples from the owner's PC, read-only, 2026-12-10 05:45 UTC (`C:\Program Files (x86)\Steam\steamapps\common\Path of Exile 2\logs\Client.txt`, 307,913 bytes, 2,901 lines from 2026-12-01; names redacted). Fixtures: `src-tauri/adaptive/tests/fixtures/`.

## Line format

`YYYY/MM/DD HH:MM:SS <ms-tick> <hex> [LEVEL Client <pid>] <message>`; a new launch starts with
`YYYY/MM/DD HH:MM:SS ***** LOG FILE OPENING *****` (no tick, no level). The pid changes per launch.

## Lines Adaptive uses

| Signal | Example (real) | Notes |
|---|---|---|
| Launch | `2026/12/09 19:49:08 ***** LOG FILE OPENING *****` | New session: active character becomes uncertain. |
| Login server | `… [INFO Client 31484] Async connecting to wdc.login.pathofexile2.com:21268` | Seen at login; treated as a session boundary like a launch (character select). |
| Area | `… [DEBUG Client 29356] Generating level 40 area "G3_7" with seed 1591858044` | Area level + id. Towns `*_town` and `Hideout*` (always 65) don't count. |
| Area name | `… [INFO Client 31484] [SCENE] Set Source [The Riverbank]` | Display name only; also fires for panels (`(null)`, `(unknown)`, `Act 3`). Ignored for decisions. |
| Level-up | `… [INFO Client 31484] : <NAME> (Sorceress) is now level 2` | Only line with name + class/ascendancy + level. `] : ` prefix = system line; chat starts with `#`, `$`, `%`, `&`, `@From`, `@To` or a name. |
| Quit | `… [INFO Client 29356] Closing game gracefully` | Session end. |
| New character hint | `Core::OpenVirtualKeyboard called with mode '0', default text '' and title 'Name'` then `Generating level 1 area "G1_1"` | A freshly made character; used only as a hint (fresh campaign, class unknown until level 2). |

Counts in that log: LOG FILE OPENING 9, Connecting to instance server 10, `[SCENE] Set Source` 67, `is now level` 1,
"has joined the area" 0, "You have entered" 0, "ascend"/"Trial" 0.

## What the log does NOT have

- No character name, class or level at login or character select. A character is known only after its next level-up.
- No line for ascending, for allocating passives, for gear, gems or stats, or for loading a filter.
- No character-select marker beyond the login-server connection.

Consequence (04-character-switching-spec): after a launch or login the active character is **uncertain** until a
level-up names it; the engine keeps working on area level alone (which is always real), with class off and no level
offset, and the app offers a quick picker of characters seen before.

## Paths

| Platform / install | Path |
|---|---|
| Windows Steam | `<Steam library>\steamapps\common\Path of Exile 2\logs\Client.txt` (libraries from `libraryfolders.vdf`) |
| Windows standalone | `C:\Program Files (x86)\Grinding Gear Games\Path of Exile 2\logs\Client.txt` (or the chosen folder) |
| macOS Steam | `~/Library/Application Support/Steam/steamapps/common/Path of Exile 2/logs/Client.txt` |
| macOS standalone | inside the app bundle `…/Path of Exile 2.app/Contents/Resources/logs/` (unverified) |
| Linux Steam/Proton | `~/.local/share/Steam/steamapps/common/Path of Exile 2/logs/Client.txt`, `~/.steam/steam/…` |
| Linux Flatpak Steam | `~/.var/app/com.valvesoftware.Steam/.local/share/Steam/steamapps/common/…` |
| Linux Snap Steam | `~/snap/steam/common/.local/share/Steam/steamapps/common/…` |
| Wine / Lutris / Heroic | `<WINEPREFIX>/drive_c/Program Files (x86)/Grinding Gear Games/Path of Exile 2/logs/Client.txt` (common prefixes searched) |

Several installs: the newest-modified `Client.txt` wins; the player can choose one. A second file `LatestClient.txt`
holds only the last launch (seen on the owner's PC); `Client.txt` is the one that is appended to.

## Rotation, size, localization

- The game can clear or rotate the file (the owner's starts 2026-12-01). The tail detects a shorter file and starts from 0.
- At start the app reads only the last 1 MB to rebuild the state, then follows the end.
- Localization: the level-up line in other client languages is **unverified**. The parser accepts the English form;
  other languages fall back to area-level-only (still safe). The pack has `log.levelup_patterns` for patch-day additions.
