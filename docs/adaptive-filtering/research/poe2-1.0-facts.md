# PoE2 1.0 facts (research 1B)

1.0 ("Conquerors of Wraeclast") launches 2026-12-11. Facts below were checked 2026-12-10; anything not
confirmed by GGG or by a real install is marked **unverified** and lives in the data pack so it can be fixed
without an app update.

## Classes and ascendancies

Sources:  (2026-12-10),
 (stored copy 2026-12-09), project notes from the
pathofexile2.com/fullrelease page read on Eldin's PC (2026-12-09), `src-tauri/src/matcher.rs` table.

| Class | Attributes (tree position) | Ascendancies | Confidence |
|---|---|---|---|
| Warrior | Str | Titan, Warbringer, Smith of Kitava | High |
| Mercenary | Str/Dex | Tactician, Witchhunter, Gemling Legionnaire | High |
| Ranger | Dex | Deadeye, Pathfinder | High |
| Huntress | Dex | Amazon, Ritualist, Spirit Walker | High (Spirit Walker: medium, new name in 1.0 lists) |
| Monk | Dex/Int | Invoker, Acolyte of Chayula, Martial Artist | High (Martial Artist: **unverified**) |
| Witch | Int | Infernalist, Blood Mage, Lich (Abyssal Lich is a variant) | High |
| Sorceress | Int | Stormweaver, Chronomancer, Disciple of Varashta | High |
| Druid | Str/Int | Oracle, Shaman | High |
| Duelist (new) | Str/Dex (Mercenary's side) | Knight, Master-at-Arms | Knight high; Master-at-Arms **unverified** (press release said "later") |
| Shadow (new) | Dex/Int (Monk's side) | Assassin, Infiltrator | Assassin high; Infiltrator medium |

Marauder and Templar are not in 1.0. The engine treats any unknown name in a level-up line as "class unknown"
(Class Awareness off) and the pack can add names on patch day.

## Campaign and endgame

- Six acts; the Interludes are removed in 1.0 (a guide summary). Acts 5 and 6 return to Oriath (24 areas).
- Area levels (early access, used until 1.0 data is checked): Act 1 = 1–15 (a guide, checked 2026-12-10), Act 2 town 17, Act 3 town 31 (real log: `G3_town` 44? see note), Act 4 town 45 (a guide/us/Act, stored copy 2026-10-24), Interludes took players from ~60 to 65.
  Note: the real 2026-12-09 log shows `G3_town` at area level 44 next to `G3_7` at 40, so towns are not a reliable act marker (already ignored).
- Endgame (waystones) starts at area level 65 (a guide; project constant `ENDGAME_LEVEL` = 65). Waystone tiers raise area level to the high 70s/80s.
- **Unverified for 1.0:** area levels of Acts 5–6 (expected to fill roughly 50–64, where the Interludes were). The phase cut points below therefore only use 65 as a hard fact.
- Typical character level per act (patch 0.5.5 guide, domistae.github.io, 2026-12-09 copy): Act 1 → 14, Act 2 → 29, Act 3 → 42, Act 4 → 52, Interludes → 59.
- XP safe zone rule of thumb (same guide, PoE convention): 3 levels + 1 per 16 character levels.

## Ascendancy timing

Source:  (EA guide).

- Points 1–2: Trial of the Sekhemas in Act 2 (Balbala's Barya) — usually character level ~22–28.
- Points 3–4: Trial of Chaos in Act 3 — usually ~35–45.
- Points 5–8: endgame trials (level 60+ / 75+ keys).
- The log has no line for ascending (0 matches for "ascend"/"Trial" in Eldin's log, 2026-12-10). The engine only
  learns the ascendancy from the next level-up line (PoE1 behavior; **unverified on PoE2** until a post-ascension sample).
  The number of points is never visible, so "more ascendancy" is approximated by phase (late campaign / endgame).

## Item classes and attributes

- Armour defense types follow attributes: Str → Armour, Dex → Evasion, Int → Energy Shield; hybrids carry two.
  Filters can test them directly: `BaseArmour`, `BaseEvasion`, `BaseEnergyShield` (already used by `presets.ts`),
  so Class Awareness needs no per-base list for body armors, helmets, gloves, boots and shields.
- Offhands: Shields (Str, Str hybrids), Bucklers (Dex), Foci (Int), Quivers (bow users).
- Weapon classes in the own rules: Bows, Crossbows, One Hand Maces, Two Hand Maces, Quarterstaves, Spears,
  Sceptres, Staves, Wands, Talismans. 1.0 adds One Hand Swords, Two Hand Swords, Daggers and Traps (20+ bases each,
  a guide summary); class names as the filter sees them are **unverified** until launch (`Unknown item class
  "Targe"` warnings in Eldin's log show the client already knows unreleased classes).
- Filters cannot see the character's level, class or ascendancy; they can see `AreaLevel`. That is why a static
  leveling-to-endgame filter is possible (console version) and character/class adaptation needs the app.

## Filter conditions used by the Adaptive layer

`Class`, `Rarity`, `BaseArmour`, `BaseEvasion`, `BaseEnergyShield`, `ItemLevel`, `Quality`, `Sockets`,
`Mirrored`, `Corrupted`, `TwiceCorrupted`, `AnyEnchantment`, `AreaLevel`; actions `Show`, `Hide`, `SetFontSize`,
`SetTextColor`, `SetBorderColor`, `SetBackgroundColor`, `DisableDropSound`. All are in the base rules 1.1.0 already
(own-filters-syntax notes), so the layer adds no untested keyword.
