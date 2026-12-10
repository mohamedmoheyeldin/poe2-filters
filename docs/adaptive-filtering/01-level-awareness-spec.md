# 01 · Level Awareness

Internal spec. Numbers live in `data/adaptive/pack.json` (`level`), not in code. Public pages never list them.

## Inputs (all from the log)

- `area_level`, `area_id` from `Generating level N area "<id>"`. Towns (`*_town`) and hideouts (`Hideout*`) are ignored.
- `char_level` from the active character's last level-up line (may be unknown).

## Phase

| Phase | Key | Area level (pack `level.phases`) | Why this cut |
|---|---|---|---|
| Early campaign | `c1` | 1–21 | Acts 1–2 start: gear is scarce, everything can be an upgrade. Act 1 is 1–15 (a guide). |
| Mid campaign | `c2` | 22–44 | Acts 2–3: first ascendancy window (a guide trials guide), Act 3 areas ~40 (real log `G3_7` = 40). |
| Late campaign | `c3` | 45–64 | Act 4 town is 45 (a guide); Acts 5–6 fill up to the endgame. **Unverified for 1.0**, only the 65 bound is firm. |
| Early endgame | `e1` | 65–71 | Endgame opens at 65 (a guide, `ENDGAME_LEVEL`). |
| Mid endgame | `e2` | 72–78 | Mid waystone tiers. |
| Late endgame | `e3` | 79+ | Top tiers; base rules treat item level 79+/82+ as the top bands. |

## Strictness step

`level.table[intensity][phase]` gives the look's strictness (0 Soft … 6 Uber Plus Strict), the same seven steps the
site builds. The look itself is fetched at that step, so colors, sounds and beams are exactly the look's.

| Intensity | c1 | c2 | c3 | e1 | e2 | e3 |
|---|---|---|---|---|---|---|
| Gather Everything | 0 | 0 | 0 | 0 | 0 | 1 |
| Relaxed | 0 | 0 | 1 | 1 | 2 | 2 |
| Balanced | 0 | 1 | 1 | 2 | 3 | 3 |
| Focused | 1 | 1 | 2 | 3 | 4 | 5 |
| Maximum | 1 | 2 | 3 | 4 | 5 | 6 |

Rationale: the base rules already loosen themselves in the campaign through `AreaLevel`, so campaign steps stay low;
the endgame row spread matches what each strictness hides in maps (rules.ts `hiddenInMaps`, `upTo`).

## Character-level offset

- `char_level - area_level >= level.over` (5) → one step stricter. `<= -level.under` (−3) → one step looser.
- Clamped to 0–6. Gather Everything never goes stricter than its table row (new-player safety).
- Unknown character level, or uncertain character → no offset.

## No flip-flopping

- Phase goes **up** as soon as a counted area is in a higher phase.
- Phase goes **down** only after `level.down_areas` (2) counted areas in a row in a lower phase **and** the area level
  is at least `level.hysteresis` (3) below the cut. One trip to a low zone changes nothing.
- `level.cooldown_secs` (90): at most one filter rewrite per cooldown, except on a character switch. A held change
  is applied at the next log event or tick after the cooldown.
- A new session or a character switch resets the counters: the first counted area sets the phase directly.

## Unknown state

No counted area yet → phase `c1` at the intensity's row (relaxed). No character → no offset, Class Awareness off.

## Pin

A pinned strictness (per character or global) replaces the table result; the status line says "pinned".
