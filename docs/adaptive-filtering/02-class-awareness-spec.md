# 02 · Class Awareness

Internal spec. Profiles: `data/adaptive/pack.json` (`classes`, `ascendancies`); reasoning in research/class-profiles.md.

## Detection

Class or ascendancy from the bracket of the level-up line. Ascendancy → base class through the pack table.
Unknown name → Class Awareness off for that character ("class not known yet").
In Custom mode the player can fix a class instead (today's fixed-class choice).

## Strength

| Strength | Off-attribute armor (none of the class's defenses) | Unusual weapons / offhands |
|---|---|---|
| 0 Off | untouched | untouched |
| 1 Light | normal + magic **dimmed** | untouched |
| 2 Medium | normal + magic **hidden** | normal + magic **dimmed** |
| 3 High | normal + magic **hidden** | normal **hidden**, magic **dimmed** |

Rare items are never touched while Always Show Valuables is on. With it off (Custom, strong warning) High also dims
off-attribute rare armor. Unique items are never touched under any setting.

Target strength by intensity step: Gather 0, Relaxed 1, Balanced 2, Focused 3, Maximum 3.

## Caps (level and class are linked)

`strength = min(target, cap)`:

| Progress | Cap |
|---|---|
| No ascendancy seen | 1 (Light) |
| Ascendancy seen, campaign | 2 (Medium) |
| Ascendancy seen, endgame (phase e1+) | 3 (High) |
| Profile confidence low (e.g. Gemling Legionnaire) | 1 |
| Character uncertain | 0 |

The number of ascendancy points isn't in the log; endgame stands in for "more ascendancy".

## Guards (Always Show Valuables)

Every hide/dim block only names armor and weapon classes from the pack, only `Rarity Normal Magic`, and carries
`Mirrored False`, `Corrupted False`, `AnyEnchantment False`, `Quality <= 19`, `Sockets <= 2`, `ItemLevel <= 81`.
So mirrored, corrupted, enchanted, 20-quality, 3-socket and top-item-level crafting bases keep the look's own rule.

## Never touched by Class Awareness

Currency, uniques, jewels, rings, amulets, belts, life/mana flasks, charms, runes, soul cores, skill/support/uncut
gems, waystones, tablets, relics, trial keys, quest items, gold, omens, essences, fragments, and any item class the pack
doesn't list (new items always show). Enforced twice: the generator can only emit pack gear classes, and the
validator (`check_layer`) rejects a layer that names anything in `never_touch` or lacks the guards.
