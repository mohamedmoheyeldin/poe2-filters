# Roadmap

> **Note (December 10, 2026):** publishing, publisher profiles, ratings, reports and top lists were retired. Mentions of them below are history. See [RETIRED-PUBLISHING.md](RETIRED-PUBLISHING.md).

Phases from [MASTER-PLAN.md](MASTER-PLAN.md) section 12. ✅ done · 🟡 in progress · ⬜ not started.

## Phase 0: inventory and docs ✅
- [x] STATUS, HANDOFF, ROADMAP, DECISIONS, DEPENDENCIES, CHANGELOG, FUTURE-GGG, MASTER-PLAN
- [x] What an "account" is today, and conflicts with the plan (DECISIONS)
- [x] pathofexile.com sign-in parked behind `FEATURE_POE_SYNC` (off), entry points removed from the UI

## Phase 1: preview overhaul 🟡
- [x] Ground scenes we own (canvas), labels scattered and pushed apart like in game
- [x] Beams with glow and animation; temporary beams fade
- [x] Minimap with icon shape, color and size
- [x] Hidden items off by default; toggle and Hold Alt show them dimmed with the rule
- [x] Rarity name colors when the filter doesn't set one
- [x] Hover: rule card (and sound if turned on); click: sound; Ctrl+click: rule text
- [x] Paste an item from the game: which rule catches it (editor Item Library)
- [x] One component on home, filter pages, publish page and the editor (frame)
- [ ] Strictness / style / phase switches next to the scene on the home and filter pages
- [ ] Phone-width pass
- [ ] Side-by-side with an in-game screenshot in `docs/preview/`, the owner signs off
- [ ] Visual regression snapshots (after Playwright is approved)
- [ ] Desktop app shows the same preview
- [ ] Font: Fontin if its license allows (now Alegreya SC, OFL)

## Phase 2: foundations ⬜
- [ ] filter-core canonical hash per section 5 (sort list values, keyword case, raw_hash) with the tests it asks for
- [ ] game-data package (RePoE PoE2 fork, pinned)
- [ ] Desktop app: community filters, changes feed, local edits, update prompt

## Phase 3: catalog + templates ⬜
- [ ] Template library pages; app filter browser; follow + ETag manifest updates

## Phase 4: community publishing with publisher keys (brought forward, 2026-12-07) 🟡
- [x] Publisher keys: name, avatar (class medallion or generated pattern), `Name #tag`, key shown once, backup file and copy, import on another browser, new key, delete profile
- [x] Turnstile (on when its keys are set), rate limits (3 profiles per connection per day, 30 publishes per day, per-key API limit)
- [x] Publish, ratings and reports without accounts; creator pages (`/p/<id>`); "your filter" actions
- [x] Admin: hide and show filters, hide from a report, publisher count
- [ ] Turnstile keys set in Cloudflare (owner)
- [x] Admin behind Cloudflare Access: code ready (`cloud/src/admin/access.ts`); switch on in the dashboard (owner)
- [x] Desktop app: import the key (keychain)

## Editor: full customization (owner's request, 2026-12-07) 🟡
- [x] Global one-click edits (Themes): remove sizes, colors, sounds, icons, beams; maximize, shift or scale sizes; transparency (`recipe.global`)
- [x] Global filter themes (Themes): edit a look shared by many rules once
- [x] Auto-adjust for build: campaign (class) and endgame (weapons and off-hands you use), independent
- [x] Customize: every rule by section with show/hide, look, reset per rule and per group (Rules tab)
- [x] Simulate: random loot, item library, paste an item from the game, design an item, area level (Preview tab)
- [x] Customize: top-level categories (Currency & Rewards, Endgame, Campaign, Miscellaneous) with our own icons, sticky section list
- [x] Simulate: click any dropped item to edit its rule in place (Ctrl+click still opens it in the output)
- [x] Review changes: Changelog › Your changes lists every change (tier moves, looks, mods, global edits, custom rules), each with Undo
- [x] Advanced tab: filter structure, test a local .filter file (syntax, base, what it changes), modules
- [x] Game mode switch: Trade league / Solo Self-Found (Hardcore drops are the same as Softcore, so no separate filter)
- [x] "Get started" cards at the top of Presets
- [x] Modules (saved in the browser, added to any filter)
- [x] Share modules with others (publisher keys): publish from Advanced, "Community modules" list, `/f/<id>` "Add to my filter"
- [x] Our own icons for each rule group (Rules tab)
- [x] Stage and filter style pickers in the class picker's look (featured panel + medallions)

## Phase 5: build-based filters ⬜
## Phase 6: GGG integration (future only, see FUTURE-GGG.md) ⏸
## Phase 7: extras ⬜

## Earlier work already done (before this plan)
Editor (tabbed layout), version history, first-visit questions, what moved, admin panel, community back end, rule updates tracking, dispatch-only website workflow.
