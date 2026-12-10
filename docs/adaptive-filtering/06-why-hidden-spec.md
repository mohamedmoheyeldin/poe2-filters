# 06 · Why Hidden

Everything Adaptive hides or dims is explained, in the app, in the file and on the website preview.

## App panel

- **Now:** one row per active rule: `Hidden|Dimmed: <category> — <layer>, <strength/step>, because <reason>` with a
  **Show this again** button (adds the rule id to `settings.show_again`; the engine then skips it; undo in the same row).
  Example: `Hidden: armor without Energy Shield (normal, magic) — Class Awareness, Medium, because Witch → Blood Mage uses Energy Shield`.
  Level row: `Strictness: Strict — Level Awareness, Balanced, because mid endgame (area level 75) and you are 6 levels above it`.
- **Would this show?** Pick an item class (and defense type for armor) and a rarity → Shows / Dimmed / Hidden by
  Adaptive and why; if Adaptive doesn't touch it: "Adaptive doesn't touch this. Your look decides at <strictness>."
- **History:** last 50 changes: time, what changed, why (kept locally).

## In the file

```
#===== Adaptive Filtering (Beta) · poe2filters.com =====
# Layer: Class Awareness · rule: armor-off-attribute · strength: Medium · intensity: Balanced
# Why: Witch → Blood Mage uses Energy Shield. Never touches rare/unique, corrupted, mirrored, enchanted, quality 20, 3 sockets, item level 82+.
Hide
	Class == "Body Armours" "Helmets" "Gloves" "Boots"
	…
```

The header block states the level decision too (strictness step, phase, why) even though it is carried by the look.

## Website preview

The live preview on /adaptive runs the same decision on sample inputs (phase, level, class, intensity) and prints
the same rows. It shows the kind of change, never numbers.
