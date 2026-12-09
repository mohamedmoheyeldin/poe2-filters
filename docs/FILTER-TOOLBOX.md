# The filter toolbox

Everything a Path of Exile 2 filter can draw or sound, and where our looks use it. The game adds no new filter actions in 1.0 (see `docs/LAUNCH-1.0.md`). If the game can't do it, the site doesn't show it: there is no glow, blinking or animation, and the preview has none either.

| Tool | Filter lines | Where we use it |
| --- | --- | --- |
| Label colors with see-through | `SetTextColor`, `SetBorderColor`, `SetBackgroundColor` (alpha 0-255) | Every look. Rank D borders and rank E text are slightly see-through; "ghost" forms fade low ranks further. |
| Label size | `SetFontSize` 1-45 | Every look's size profile. |
| Light beam | `PlayEffect <color>` | Top ranks keep a standing beam. |
| Flare | `PlayEffect <color> Temp` | Shows only as the item lands. Forms with `flare` use it for the middle ranks; it is the main moment in Starfall. |
| Minimap mark | `MinimapIcon <size> <color> <shape>` | Every look. A form's `mark` reserves one shape and color for the very best drops (Starfall: white cross). |
| Alert sound | `PlayAlertSound`, `PlayAlertSoundPositional` | Every alert. "Heard from: where it dropped" (default) writes the positional line. |
| Our own sound files | `CustomAlertSoundOptional "p2f-<pack>-<slot>.mp3"` | The sound library. Written after the game alert line, so without the files (and on consoles) the game alert plays. Several files separated by `;` make the game pick one at random (Resonance). |
| Item clink | `DisableDropSound`, `DisableDropSoundIfAlertSound` | Rules with an alert silence the clink so the alert is clean; ghost and rank E rules are fully silent. |
| Escalation | `AreaLevel`, `StackSize`, `WaystoneTier` | Forms with `grow` copy rules one rank up for big stacks (5+, 10+), high waystones (tier 11+) and the campaign (Rising Tide). |
| Armor type | `BaseArmour`, `BaseEvasion`, `BaseEnergyShield` | "Your armor" in the editor's build step, and every class filter. |

## Code

- `cloud/src/filter/template.ts`: looks, forms (`flare`, `ghost`, `mark`, `value`, `grow`), alert packs, the four exclusive looks.
- `cloud/src/filter/sound-library.ts`: the ten sound packs and their slots. Files live in `cloud/public/sounds/` and are made by `design/sounds/make-sounds.py` (fully synthesized, our own). `node cloud/scripts/check-sounds.mjs` checks every file exists.
- `cloud/src/filter/presets.ts`: `applyDefenseRules`. Class data is in `cloud/src/shared/lists.ts`. There is no per-ascendancy feature (removed: too hard to keep correct).
- `cloud/src/filter/mains.ts`: main filters. /filters shows one card per look; strictness, class and sounds are choices on the card, and the filter is built from them.
- `cloud/src/filter/looks-more.ts`: 210 generated looks in seven families. Edit `design/looks/palettes-*.txt` and run `design/looks/build-looks.py`.
- `cloud/src/community/listed.ts`: the site's ready-made filters (261).
- `cloud/test/filter-toolbox.test.ts`: tests for all of the above.

## The site's own rules and item tiers

Every poe2filters.com look is drawn over the site's own base, never over NeverSink's file (Eldin, 2026-12-09). NeverSink's filter is only used when the player picks his look.

- `cloud/src/filter/own/dictionary.ts`: the item dictionary. Families (currency, omens, essences, runes, fragments...) with items in tiers S to E. Tiers are judged by rarity and usefulness, not by trade prices.
- `cloud/src/filter/own/rules.ts`: `ownBase(level)` writes the rules for strictness 0 to 6, tagged `$type-> $tier-> +rank: +group:` so the look engine and the editor's tier lists read them. `OWN_BASE_VERSION` is the version written into every file.
- `recipe.ts applyRecipe` switches to this base for every original look. The header and the license block (MIT, poe2filters.com) come from `layout.ts` and `header.ts OWN_LICENSE`.
- Other authors' filters are reference for how rules are structured. Never copy their tier lists.

Keeping it current after a patch:

1. On a PC (cloud machines can't reach pathofexile.com): `node cloud/scripts/check-item-names.mjs`. It lists new items without a tier and fails on any name the game doesn't have.
2. Give new items a tier in `dictionary.ts`, fix renamed ones, raise `OWN_BASE_VERSION`.
3. Run the tests and release. Share-link filters in the desktop app update because their revision includes `OWN_BASE_VERSION`.

Until an item is tiered it still shows in game through the last rule, "New and unknown items".

## To verify once 1.0 is live

- The new shield classes in `SHIELDS_1_0` come from press coverage of 1.0. They are only written when NeverSink's filter names them, so a wrong name can't break a filter.
