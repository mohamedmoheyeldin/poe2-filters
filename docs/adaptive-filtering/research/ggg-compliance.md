# GGG rules that apply to Adaptive Filtering (research 1A)

Checked 2026-12-10. GGG does not certify third-party tools, so the project stays strictly inside the published text.
Quotes are short excerpts; the linked pages are the source.

## Sources

| Source | Link | Checked |
|---|---|---|
| Terms of Use, section 7 "Restrictions" (no date on the page; privacy policy says "Last Updated: October 2024") | https://www.pathofexile.com/legal/terms-of-use-and-privacy-policy | 2026-12-10 |
| Developer docs, "API Policies and Third-Party Requirements" (stored copy 2026-12-09) | https://www.pathofexile.com/developer/docs#policy | 2026-12-10 |
| Community macro guide quoting GGG staff (not official; last edited 2026-08-17) | https://www.pathofexile.com/forum/view-thread/2077975 | 2026-12-10 |
| Item filter syntax (keywords) | https://www.pathofexile.com/item-filter/about | 2026-12-10 (via project notes `own-filters-syntax`) |
| Project's own GGG notes | [GGG_COMMUNICATION.md](../../GGG_COMMUNICATION.md), [FUTURE-GGG.md](../../FUTURE-GGG.md) | 2026-12-10 |
| Reload test on a real install | [MATCH-MY-CHARACTER.md](../../MATCH-MY-CHARACTER.md#can-it-be-fully-automatic) | 2026-12-09 |

## What the rules say

### Terms of Use, section 7 (without GGG's prior written approval you may not …)

- **7b** modify or adapt the game client or its data, including through third-party tools.
- **7c** "Utilise any automated software or 'bots'" in relation to the services. <!-- us-english-ok -->
- **7e/7i** connect to the servers through software other than the client; reverse engineer the client or its protocols.
- **7f** use data-gathering tools to extract information from the website.
- **7g** "Use any meta tags or other hidden text which incorporate Grinding Gear Games' name" or trademarks.

### Developer policy (third-party requirements)

- Three kinds of software: websites (safest), "Executable apps that run independently from the game" (allowed), and "Executable apps that interact with the game or game files" (against 7b, 7c, 7i; "immediate account termination").
- Client logs, screen and clipboard: "You may only read this information as long as the user is aware of what you are doing with that data." Screen/clipboard reads once per key press (Adaptive reads neither).
- Macros: "must be invoked manually by the user"; triggers from "timers, reacting to file changes, or from reading the screen are not allowed"; one action per press. (These describe tools that act in the game. Adaptive takes no action in the game at all.)
- Not official: "You may not present your project or tool in a way that could be construed as it being developed or officially authorised" by GGG. Public apps show: "This product isn't affiliated with or endorsed by Grinding Gear Games in any way." <!-- us-english-ok -->
- Commercial use of GGG IP isn't allowed (the project is free).

### Filters

- Players install loot filters by placing `.filter` files in the game's filter folder (`Documents/My Games/Path of Exile 2`), selected in Options → Game → Item Filter. GGG's own filter page documents the syntax for players and tool makers.
- The game does not reload a changed file by itself (tested 2026-12-09: no reload on area change; `/itemfilter` did not load it; the Reload button next to the filter did).

## How Adaptive Filtering reads these rules

1. **The log is read, never written, and the player knows.** The log is read only while Adaptive is on, after the player confirmed the "How Adaptive Filtering works" popup that says exactly what is read and why. That is the policy's "user is aware" condition.
2. **No interaction with the game or its files.** The game's files (`Path of Exile 2/` install folder, `Content.ggpk`/bundles, the client) are never opened for writing; the log is opened read-only with shared access. The filter folder is the player's own documents folder where players save filters by hand; filter files are player content, not game data. Writing only our own `.filter` file there is what every filter website's "save to folder" does.
3. **No input, no automation of game actions.** No keys, clicks, chat commands, clipboard writes or window messages to the game; no timers that act in the game. The app changes a file; the player decides when to press Reload. Reacting to the log is allowed reading (with awareness); the "reacting to file changes" macro ban is about macros that then act in the game, and Adaptive never does.
4. **Display-only alert.** The Reload Alert is a separate always-on-top window that never takes focus, ignores the mouse, and never touches the game's window.
5. **No server traffic to GGG.** The app doesn't call GGG at all (the release build is checked for GGG endpoints in `release.yml`).
6. **Names and trademarks.** Visible text only; no meta keywords or hidden text with GGG's names; the not-affiliated sentence in the footer and the app's About screen; no GGG logos; game art only as today (item pictures on the website, never in the app or a filter).

## Open / unverified

- GGG has never written specifically about log-driven filter rewriting. Exile Advisor and other public tools read the log; none is known to have been actioned. Stay conservative: if GGG ever says otherwise, Adaptive must be switched off by a data pack flag (`kill_switch` in the pack) without an app update.
- Exact Options tab/button names on 1.0 (Dec 11): confirm in game on launch day; the words live in the data pack (`texts.reload_path`) so they can be fixed without an app update.
