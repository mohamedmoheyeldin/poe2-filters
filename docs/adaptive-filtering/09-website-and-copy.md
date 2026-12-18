# 09 · Website and copy

Voice: first person singular ("I"), never "we" (DESIGN-RULES). The owner's popup text said "We detect it for you"; it is
written as "The app detects it for you" / "I follow …" to keep that rule (DECISIONS.md 2026-12-10). US English.
All six languages (en, pt, es, de, ru, ko): feature names stay in English inside translated text, like the app's
other UI names (translations note, 2026-12-09), with a translated explanation beside them.

## Pages

| Page | Content |
|---|---|
| `/adaptive` (+ `/pt/adaptive` …) | "How Adaptive Filtering works" (Beta). Hero: reads your local log → knows area, level, class, ascendancy → adjusts your filter → you click Reload. Diagram (four boxes + arrows, drawn in HTML/CSS). The seven parts working together (Level Awareness, Class Awareness, Adaptive Intensity, your look, Always Show Valuables, Why Hidden, Reload Alert). Five examples. Live preview with Why Hidden. The 3 steps incl. in-game Reload. GGG rules section. PC-only note. Console section. Privacy note. Beta/community message. FAQ. Hidden demo slot. |
| `/lootsync`, `/auto-strictness` (+ prefixes) | 301 → `/adaptive`. |
| `/` | The LootSync section becomes Adaptive Filtering (Beta), with the hidden demo slot and "Latest update" link to /changelog. |
| `/desktop` | Section renamed; PC-only wording. |
| `/console` | New section "What about Adaptive Filtering?" + the owner's message + static leveling-to-endgame versions with a manual class pick, labeled "static version". |
| `/report` | Report a Bug + Feedback & Suggestions form (see below). Linked in header menu ("Report a bug"), footer, /about, /adaptive. |
| `/changelog`, `/changelog.xml` | Built from docs/CHANGELOG.md (see 10). |
| Footer | "PoE2 Filters by Mohamed Moheyeldin · poe2filters.com · Code: Apache 2.0 · Adaptive engine: all rights reserved · Filters: CC BY 4.0" + the not-affiliated sentence. |

## Fixed wording

- PC-only: "Adaptive Filtering is only for PC players (Windows, macOS, Linux and Steam Deck in desktop mode) using the
  desktop app, because it reads the game's log file on your computer."
- Console: "I'm exploring different ways to bring more of this to console players and will keep everyone updated."
- Beta: "Adaptive Filtering is in Beta. I've tested it in every way I can and I'm doing my best to keep the website
  and every filter updated. If anything doesn't work as expected, please report it. Suggestions, enhancements and
  changes are very welcome, and I'm happy to work with anyone who wants to help make the app better."
- Privacy: "The log is read on your computer and never uploaded. Adaptive Filtering sends nothing about your
  character anywhere."
- No "only tool" claim. No thresholds, tables or scoring on public pages.

## Examples (public)

1. Fresh Act 1 Witch: everything useful shows; once she reaches level 2 the app knows she's a Witch and dims armor without Energy Shield.
2. Over-leveled Warrior back in Act 2: one notch stricter while he's far above the zone; back to normal in his own zone.
3. Ranger right after ascending: the next level-up shows Deadeye; class filtering can go from dimming to hiding.
4. Endgame character → new character: the first area tells the app this isn't the old character; it goes back to relaxed until the new one levels up.
5. Always Show Valuables: currency, uniques, jewels, rings, amulets, belts, flasks, charms, runes, gems, waystones, tablets and quest items are never touched, and neither is corrupted, mirrored, enchanted or top crafting gear.

## FAQ

Is this allowed by GGG? · Does it need my account? (no, only your local log) · Will I miss loot? · Any class can use
any weapon, so why hide weapons? · Why do I need to reload? · What about consoles? · Can I use your filters? (yes, CC BY 4.0).

## Demo slot

`cloud/public/media/adaptive-demo.mp4` (or `.webm`, `.gif`). `web/src/lib/demo.ts` asks `HEAD /media/adaptive-demo.*`
once; nothing renders when no file exists. To add: drop the file in `cloud/public/media/`, deploy. Documented in
docs/ADAPTIVE-FILTERING.md.

## Report a bug / feedback

- Form fields: type (bug / suggestion / filter issue), app version, data pack version, OS, game version, look and
  settings (Auto/Custom, intensity, toggles), class/ascendancy, level, expected, what happened, steps, screenshot
  (link field: paste an image link; no file storage), optional contact.
- Route `POST /api/report`: Turnstile (when configured), 5 per IP per hour (existing rate limiter), sizes capped,
  then creates a GitHub issue in the project repo with labels through the Worker's existing `GITHUB_TOKEN` when it
  has issue permission; otherwise (or on failure) falls back to the `ALERT_EMAIL` send_email binding; if neither is
  configured the page shows a prefilled GitHub "new issue" link and the contact address. Cheapest reliable route:
  no storage, no new service.
- App: "Report a problem" opens `/report?…` in the browser with the diagnostic fields in the URL fragment (never sent
  to the server until the player presses Send), optional 20-line log snippet with names replaced by `<name>`.
- GitHub templates: bug, suggestion (exists as feature_request), new "Filter issue".
