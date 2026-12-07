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
- **No filter can break the game.** `recipe.ts fitClasses` only writes a `Class == ...` name that NeverSink's own filter already uses. Until NeverSink ships 1.0 tiers, swords, daggers and traps are left out of every preset and rule, and any rule left with no class is skipped. When his 1.0 release lands, the release job rebuilds every filter and the new classes appear by themselves.
- **Prices follow the new league by themselves.** `cloud/src/prices/ninja.ts` picks the league the price source lists first. It skips Hardcore, SSF, Ruthless, Standard and the old "Early Access" leagues, and picks the matching Hardcore league for the Hardcore option. When the league changes, last league's prices are dropped at once, and filters keep NeverSink's tiers until the new league has enough trade to pass the sanity checks. the price source is retried every 15 minutes.
- **Health:** `GET /api/health` shows `prices.league`, `ageMin`, `stale`, `failures` and `error`. The logs say `prices_league_changed`, `prices_league_waiting` and `prices_stale` (level alert).

## Launch-day checklist

1. **NeverSink's 1.0 release.** Watch https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2 (commits and releases). The release job picks it up within the hour. Then open a Duelist filter's text (`/api/filters/flt_p2fduelistcampaign/text`) and check that `"One Hand Swords"` or `"Daggers"` appear in the class lines.
2. **Weapon class names.** If GGG's names differ from `CLASS_WEAPONS_1_0` in `lists.ts` (for example "Swords" instead of "One Hand Swords" and "Two Hand Swords"), fix them there. Until then those rules only lose the unknown names, so nothing breaks.
3. **Master-at-Arms.** If it isn't in the game on day one, take it out of `CLASSES_1_0` and put it back when it ships.
4. **Where maps start.** If Acts 5 and 6 move the first map level away from 65, change `ENDGAME_LEVEL` in `lists.ts`. Every preset and starter description follows it.
5. **Prices.** Within a few hours of launch, `/api/health` should show `league: "Conquerors of Wraeclast"` and `stale: false`. If the price source names the league differently, nothing needs changing, because the first listed league is used.
6. **Launch before midnight PST.** If GGG launches early, set `LAUNCH_1_0_AT` to the real time and deploy.

## Sources

- GGG and press: https://store.epicgames.com/news/path-of-exile-2-1-0-release-date-free-to-play-december-11
- 
- 
- 
- 
- the price source API: 
