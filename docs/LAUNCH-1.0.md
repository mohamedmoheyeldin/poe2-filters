# PoE2 1.0 launch (11 December 2026)

What 1.0 brings that matters to poe2filters.com, what is already prepared, and the few checks left
for launch day. Research: 7 December 2026, from GGG's Steam post and press coverage (sources below).

## What 1.0 adds

- **Date:** 11 December 2026, Pacific time. Free to play on PC (Steam, Epic, standalone), PlayStation 5 and Xbox Series X|S; Mac support arrives too. GGG hasn't given the hour yet.
- **Duelist** (swords): ascendancies **Knight** and **Master-at-Arms**. Some sources say Master-at-Arms arrives a little after launch.
- **Shadow** (daggers and traps, stealth): ascendancies **Assassin** and **Infiltrator**.
- No other class gets a new ascendancy until the Marauder and Templar ship.
- **League:** Conquerors of Wraeclast (a siege league: troops, strongholds, castles, faction conquest). The Early Access leagues become "Early Access" and "Early Access Hardcore": no new characters there, and every league starts with an empty stash.
- **Campaign:** Acts 5 and 6 (Oriath), with 24 new areas. GGG hasn't published area levels.
- **Items:** "over 200 new base item types", 40+ new uniques and 70+ reworked ones, plus a new crafting material from conquered castles (Reforging, fractured mods). The exact item class names for swords, daggers and traps aren't public yet.
- **Endgame:** 150+ maps, and an Atlas tree reforged into 70 nodes.

## What is ready (no action needed)

- **Classes switch on by themselves.** `cloud/src/shared/lists.ts`: `LAUNCH_1_0` turns true at 00:00 PST on 11 Dec (`LAUNCH_1_0_AT`). From then on the Duelist and Shadow appear in every class picker, on /filters, on the charts and as avatars, and the scheduled job lists their ready-made filters: a campaign and a mapping filter per class, plus an endgame filter per ascendancy. Their medallions and blurbs are in `class-emblems.ts`, and their looks are in `listed.ts` (`CLASS_LOOK`, `ASC_LOOK`).
- **No filter can break the game.** The site's own filters are built from `cloud/src/filter/own/` (own rules and item dictionary). They only write Class and BaseType names checked against GGG's item list (`node cloud/scripts/check-item-names.mjs`). Swords, daggers and traps are not in the own rules until their exact class names are confirmed in game; until then that gear shows through the "Other gear" and "New and unknown items" rules. the base filter keep following his releases.
- **No trade prices.** Eldin removed the third-party price source (2026-12-07): the site's filters use their own tiers (judged by rarity and usefulness, not prices), so nothing price-related changes at launch.

## Launch-day checklist

1. **the base's 1.0 release.** Watch (the earlier filter source) (commits and releases). The release job picks it up within the hour. Then open a Duelist filter's text (`/api/filters/flt_p2fduelistcampaign/text`) and check that `"One Hand Swords"` or `"Daggers"` appear in the class lines.
2. **Weapon class names.** If GGG's names differ from `CLASS_WEAPONS_1_0` in `lists.ts` (for example "Swords" instead of "One Hand Swords" and "Two Hand Swords"), fix them there. Until then those rules only lose the unknown names, so nothing breaks.
3. **Master-at-Arms.** If it isn't in the game on day one, take it out of `CLASSES_1_0` and put it back when it ships.
4. **Where maps start.** If Acts 5 and 6 move the first map level away from 65, change `ENDGAME_LEVEL` in `lists.ts`. Every preset and starter description follows it.
5. **Item pictures.** `GET /api/icons` should still answer. If GGG renames items, the pictures follow within a day (`cloud/src/art/icons.ts`); missing ones fall back to our drawn icons.
6. **Launch before midnight PST.** If GGG launches early, set `LAUNCH_1_0_AT` to the real time and deploy.

## Filter-related 1.0 news (checked 9 December 2026)

- **No new filter actions.** GGG's filter page lists the same actions as before; nothing in the 1.0 notes adds a way to draw or sound a drop. Since `feature/filter-visuals-v2` every site look uses all of them (docs/FILTER-TOOLBOX.md).
- **Shields are reported to split** into Tower Shields, Crest Shields and Targes (bucklers stay shields). `SHIELDS_1_0` in `lists.ts` lists them; they appear in rules once the base filter uses those names. Check the names on launch day (step 2 above).
- **League crafting items:** Crimson Iron, Scarlet Hide, Vermilion Gold and the Bloodvials of Komaki, Eldra and Rithva (Conquerors of Wraeclast), plus the Soul Core of Vizoma and new runes. Their tiers come with the base's 1.0 release; until then the unknown-item rule shows and sounds them.
- pathofexile2.com/fullrelease needs a browser and can't be read from the cloud workspace; the list above is from press coverage of the patch notes (a guide, a guide).

## Sources

- GGG and press: https://store.epicgames.com/news/path-of-exile-2-1-0-release-date-free-to-play-december-11
- 
- 
- 
- 

## Launch-day result (11 Dec 2026)

- The game's 1.0 item classes (checked against a 1.0.0 filter's class names): One Hand Swords, Two Hand Swords, Daggers, Traps, and shields split into Tower Shields, Crest Shields and Targes (Bucklers stay). Early Access's "Shields" class is gone. Our own rules, presets, class weapons, the preview and the Adaptive data pack now use these names; OWN_BASE_VERSION 1.2.0 rebuilds every stored filter.
- Master-at-Arms is part of 1.0 (revealed the day before launch), so CLASSES_1_0 stays as it is.
- The 1.0 campaign ends with Act 6 at area level 64, so maps still start at 65: ENDGAME_LEVEL is unchanged.

