# 03 · Adaptive Intensity

## Steps

Five steps, one name each (final names; "Strict" was dropped as a step name because the site already has a
strictness called Strict):

0 Gather Everything · 1 Relaxed · 2 Balanced · 3 Focused · 4 Maximum

## Auto (default)

One slider. It selects the row for Level Awareness and the target for Class Awareness; the engine keeps adapting.
First run asks "New to Path of Exile 2, or returning?": New → Relaxed, Returning → Balanced. Gather Everything
hides nothing the look itself doesn't hide at its softest step.

## Custom

- Level slider and Class slider (same five steps), each with an on/off toggle.
- Class: "From the game" or a fixed class.
- Always Show Valuables toggle (on by default).
- Warnings (allowed, but marked):

| Combination | Mark | Reason shown |
|---|---|---|
| Class step more than one above Level step | Not recommended | "Class Awareness would hide more than your level calls for." |
| Level off, Class at Focused/Maximum | Not recommended | "Without Level Awareness the class layer doesn't know how far you are." |
| Always Show Valuables off | Strong warning | "Valuable items for other classes can be dimmed. Not recommended." |
| Maximum before the endgame | Not recommended | "Maximum is meant for maps." |

- "Back to Auto" restores the Auto slider at the nearest step.

## Extras

- Pin a strictness (global or per character): Level Awareness stops moving; Class Awareness continues.
- Per-character intensity (optional; default = the global one).
- Follow a character: removed (Eldin, 2026-12-12). The app follows whoever levels up, in the background.
- Status line: `Act-phase · Lv N · Class → Ascendancy · Level: <step name> (<strictness name>) · Class: <strength> · showing <defenses> armor`.
  Example: `Mid campaign · Lv 38 · Witch → Blood Mage · Level: Balanced (Regular) · Class: Medium · showing Energy Shield armor`.
  (The log has no act number; the phase name is shown instead of "Act 4".)

## Migration from LootSync

| Old | New |
|---|---|
| mode off | Adaptive off |
| mode switch, Auto values | Auto, Balanced, needs confirmation before the first write |
| mode switch, manual campaign/maps levels | Custom: Level on, intensity = step whose endgame strictness is nearest the old maps level; Class as before |
| mode suggest | Adaptive on (Auto, Balanced), needs confirmation; its extra file is removed on confirm |
| class "" / auto / all / <Class> | Class from the game / from the game / Class off / fixed class |
| fixed strictness (both levels equal) | Pin at that strictness |
