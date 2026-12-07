# Colour

## Why these colours

- **Warm near-black, never pure black.** The game's own menus are dark stone and old metal, so a
  dark site feels like home to someone who just alt-tabbed out. Pure black (#000) next to bright
  labels causes halation (glowing edges) and looks cheap on OLED; a warm tint (`neutral-950`
  `#110f0d`) feels like leather and stone and keeps loot colours true.
- **Layers by lightness, not by colour.** Page `bg` (950) → boxes `surface` (900) → `raised` (800)
  for hover and inputs. Each step is small, so depth reads without borders shouting.
- **Parchment text.** Text is warm off-white (`neutral-50`), body text a step down (`neutral-300`),
  hints another (`neutral-400`). Three levels are enough for hierarchy; all pass AA on every layer.
- **One accent: muted bronze-gold.** Gold is the colour of rare loot and of the game's own frames,
  so it reads as "important" to PoE2 players without explanation. Muted, not yellow, so it doesn't
  fight the filter's own yellow rares. It marks the primary action, the current choice, links and
  focus. Never more than one gold button in view.
- **Game colours mean game things.** Rarity, beams and map-icon colours (`--color-rarity-*`,
  `--color-beam-*` in `poe2-theme.css`) appear only on loot, labels and previews. A red button would
  look like a red-tier drop.
- **Status colours** (success, warning, error) are tuned for the dark layers and always come with a
  word or an icon.
- **NeverSink blue** (`--p2-neversink`, sky 400) is reserved for his name tag, so his credit is
  recognisable at a glance. Nothing else uses it.

## Roles (use these, never a ramp step)

| Role | CSS | Points at | For |
|---|---|---|---|
| bg | `--p2-bg` | neutral 950 | The page |
| surface | `--p2-surface` | neutral 900 | Boxes, cards, bars |
| raised | `--p2-raised` | neutral 800 | Hover, inputs on a box |
| line | `--p2-line` | neutral 800 | Box borders, dividers |
| line-strong | `--p2-line-strong` | neutral 700 | Control and hover borders |
| text | `--p2-text` | neutral 50 | Headings, strong text |
| text-2 | `--p2-text-2` | neutral 300 | Body text |
| text-3 | `--p2-text-3` | neutral 400 | Leads, hints, muted |
| brand | `--p2-brand` | brand 500 | Selected borders |
| brand-solid | `--p2-brand-solid` | brand 600 | Primary buttons |
| brand-text | `--p2-brand-text` | brand 300 | Links, active tabs |
| kicker / focus | `--p2-kicker`, `--p2-focus` | brand 400 | Kicker line, focus rings |

In React pages the Untitled UI names (`text-primary`, `bg-secondary`, `border-secondary`…) are
mapped onto the same values in `web/src/styles/poe2-theme.css` and `theme.css`.

## Contrast

Measured on every build (`node design/build-tokens.mjs`), shown live on `/design` › Colour ›
Contrast. Minimums: 4.5:1 for text, 3:1 for large text (24px, or 18.66px bold), focus rings and
control boundaries.

| Use | Pair | Ratio | Needs | Result |
|---|---|---|---|---|
| Headings on the page | `role.text` on `role.bg` | 16.56:1 | 4.5:1 | Pass |
| Headings in a box | `role.text` on `role.surface` | 15.15:1 | 4.5:1 | Pass |
| Body text on the page | `role.text-2` on `role.bg` | 9.15:1 | 4.5:1 | Pass |
| Body text in a box | `role.text-2` on `role.surface` | 8.38:1 | 4.5:1 | Pass |
| Body text on a raised control | `role.text-2` on `role.raised` | 7.19:1 | 4.5:1 | Pass |
| Leads and hints on the page | `role.text-3` on `role.bg` | 6.42:1 | 4.5:1 | Pass |
| Leads and hints in a box | `role.text-3` on `role.surface` | 5.87:1 | 4.5:1 | Pass |
| Links | `role.brand-text` on `role.surface` | 9.17:1 | 4.5:1 | Pass |
| Kicker | `role.kicker` on `role.bg` | 7.88:1 | 3:1 | Pass |
| Primary button label | `role.on-brand` (ink) on `role.brand-solid` (brand 400) | 7.88:1 | 4.5:1 | Pass |
| Primary button, top and bottom of the gild | ink on brand 200 / brand 500 | 12.59 / 6.14:1 | 4.5:1 | Pass |
| Headings and hints on a plate | `role.text` / `role.text-3` on `color.stone.top` | 14.14 / 5.48:1 | 4.5:1 | Pass |
| Focus ring | `role.focus` on `role.bg` | 7.88:1 | 3:1 | Pass |
| Error / success / warning text | on `role.surface` | 7.69 / 9.64 / 8.06:1 | 4.5:1 | Pass |
| NEVERSINK tag | `neversink` on `role.surface` | 9.10:1 | 4.5:1 | Pass |
| Filter text, strings, numbers | on `role.surface` | 12.89 / 11.01 / 8.89:1 | 4.5:1 | Pass |
| Filter comments | `code.comment` on `role.surface` | 3.80:1 | 3:1 | Pass (secondary) |

### Fixed: the primary button

White on the old gold button was 4.42:1 at rest and 3.11:1 on hover, below the 4.5:1 a 16px label
needs. The "Forged" look uses **dark ink on gold** instead: `neutral-950` on the gilded fill
(`brand-200` to `brand-500`) is between 6.1:1 and 12.5:1. It also reads like the game's own gilded
buttons. Check marks and radio dots on gold use the same ink.

## Colour-blind safety

About 1 in 12 men and 1 in 200 women see colour differently, most often red and green. Rules:

1. **Never colour alone.** Status has a word or an icon (✓ Up to date, ✗ Couldn't update). Tiers
   have names. Selected cards have a border and glow, not only a tint.
2. **Pairs that must differ, differ in lightness too.** Success green (`#56ba76`) and error red
   (`#e25848`) are close in lightness, so they always carry words. NeverSink blue stays distinct
   under all three types.
3. **Check it.** `/design` › Colour has a "See it as" switch that simulates protanopia,
   deuteranopia, tritanopia and greyscale (Machado, Oliveira & Fernandes 2009 matrices) over the
   palette and labels.
4. **Filters themselves** are the player's choice, but our own filter looks pair every tier
   colour with a size, beam and map-icon shape, so tiers survive colour blindness in game too.

## Game colours

Kept in `web/src/styles/poe2-theme.css` (`--color-rarity-*`, `--color-beam-*`) because they come
from the game and the filter format, not from our brand. They are documented on `/design-system`.
They move into the token source when the filter-looks work settles them.
