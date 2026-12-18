# Match my character / LootSync

This feature is now **Adaptive Filtering**: see [ADAPTIVE-FILTERING.md](ADAPTIVE-FILTERING.md).

History: "Match my character" (app 0.4.0) became "Auto Strictness", then "LootSync" (Beta V3 to
V5), and was extended and renamed to Adaptive Filtering in Beta V6. Old settings (`auto_match` in
the app's settings file) are migrated on first start; old pages (/auto-strictness, /lootsync)
redirect to /adaptive. What the game's log contains is recorded in
[adaptive-filtering/research/](adaptive-filtering/research/).

The two sections below are kept from the old document because they record tests on a real install.

## Can it be fully automatic?

No, not within GGG's rules. Tested on the owner's PC on 2026-12-09 with
`C:\Projects\poe2-reload-test.ps1` (copy in project files, auto-match/reload-test.ps1), which
rewrote a selected test filter red > blue > green:

- The game did NOT pick up the changed file by itself, and not after an area change either.
- The reload button next to the filter in Options > Game > Item Filter did load it.
- `/itemfilter <name>` in chat did not.

So "Switch automatically" writes the right filter and the notification asks for one click on
reload (`RELOAD_HINT` in src-tauri/src/matcher.rs); the next login loads it too. Pressing that
button for the player would mean sending input to the game, which the app never does.


## Level-up line confirmed (2026-12-09, real install)

A new Sorceress reaching level 2 wrote: `[INFO Client 31484] : <name> (Sorceress) is now level 2`. Same format as PoE1, so
the parser was right. Nothing names the character or class at login or on entering an area: a character is unknown until its
first level-up in the part of the log the app reads (the last 1 MB at start). "[SCENE] Set Source" also fires for menus
("Act 1", "(unknown)"), so areas come from "Generating level" lines only. Links copied with LootSync from a plain site look
carry `&look=<id>&cls=<class>`: empty class means "from the game", `all` means every class.

