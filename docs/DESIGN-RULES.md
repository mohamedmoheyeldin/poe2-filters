# Design rules

Every page (React pages in `web/`, the editor in `cloud/public/editor.*`, the desktop app where it
applies) follows these rules, so the whole site looks like one thing. When a page breaks a rule,
fix the page, not the rule. Changing a rule needs Mohamed's OK, and goes here first.

## Tokens

Every value below comes from the design tokens in [`design/tokens/`](../design/tokens) (W3C Design
Tokens format: primitive, semantic and component tiers). `node design/build-tokens.mjs` turns them
into [`cloud/public/tokens.css`](../cloud/public/tokens.css) (`--p2-*`: fonts, type scale, colors
and their roles, spacing, radii, control sizes, motion) and `ui/tokens.css` for the desktop app.
`tokens.css` is served at `/tokens.css` for the editor and the plain pages, and imported into the
React pages' build, where `web/src/styles/poe2-theme.css` maps Tailwind's names onto it. Change a
value in the JSON, never in a page or in the generated CSS. CI fails if the CSS is out of date or a
text color drops below its contrast minimum.

The full design system (principles, color, type, layout, flows, brand, print, the app) is in
[`docs/design-system/`](design-system/README.md); the living reference is `/design`.

React pages build with three shared pieces in `web/src/components/site-shell.tsx`: `PageHeader`
(the title band, also on the home page), `Section` (a full-width section with its h2 and lead), `Panel`
(a box), `Disclosure` (a question that opens, same box) and `LinkCards` (a grid of link Panels,
e.g. About › Credits). Every loot preview is `FilterPreview` in
`web/src/components/poe2/preview-panel.tsx`: optional choice rows (`PreviewChoice`, `StageChoice`)
in a box above the same `LootPreview` scene, so it looks the same on every page.

NeverSink's own filters always carry the **NEVERSINK** tag (`SourceBadge` in
`web/src/components/poe2/community.tsx`, color `--p2-neversink`). It links to
`/filters?source=neversink`. Don't reuse that color for anything else.

## Text

| Use | Font | Size | Notes |
|---|---|---|---|
| Page title (h1) | Cinzel, weight 500 | 36px (48px for the home hero) | One per page. Same look as the home hero. |
| Section heading (h2) | Cinzel, weight 500 | 24 to 26px | Centered, with a short gold rule and a lead line under it (Eldin, 2026-12-07). |
| Card / box heading (h3, h4) | Cinzel, weight 500 | 18 to 20px | |
| Kicker (small line above a heading) | Cinzel, caps, tracked | 12px | Gold (#c9a058). |
| **Body text** | Inter | **18px**, line height 1.6 | The size of the home page's lead paragraph. Every paragraph, list and lead line. |
| Buttons, tabs, inputs | Inter, weight 600 for buttons | 16px | |
| Hints, captions, fine print | Inter | 14 to 16px | Only for secondary information. |
| In-game labels (previews) | Alegreya SC | from the filter's SetFontSize | Never used for UI text. |

In code: React pages use Tailwind's `text-md` for body text (18px), `text-sm` (16px) for
secondary text and `text-xs` (14px) for fine print; `h1`–`h4` get Cinzel automatically
(`web/src/styles/poe2-theme.css`). The editor follows the same sizes in its "Site rules" block at
the end of `cloud/public/editor.css`.

## Layout

- Sections are full width and stacked; one column of boxes per section. Pages use `px-4 md:px-8`.
- Every section starts with a centered heading, a short centered gold rule and a one-line lead (18px, tertiary color). The page title band is centered too: kicker, h1, lead, then the actions in a row. The header nav sits in the middle of the bar.
- Boxes are centered inside too (Eldin, 2026-12-07): Panel, DocBox and Disclosure center their title and short text (`.p2-center`). Lists, code, tables and form fields keep a straight start edge. Forms, checklists, the rule viewer and the privacy and terms pages use `align="start"`.
- **The standard section** (Eldin, 2026-12-07: "everything should look like the 'Which strictness should I pick?' section"): a centered heading with its gold rule and lead, then the content in gold-bordered Panels. In a Panel, labeled controls sit in an even grid, the result line is centered and the buttons are centered under it. A section's own sub-headings (h3), intro lines and rows of buttons are centered by `.p2-section` itself, so no page needs its own wrappers. Live example on /design#components.
- Boxes ("panels") are rounded (12px), with a 1px gold border (`--p2-panel-border`, from `role.panel-line`; brighter on hover), on the surface color.
- Choices (stages, styles, classes, grounds) are picture cards: picture on top, Cinzel name, one
  short line. The chosen one has a gold border and glow.
- The site header and footer are the same on every page, including the editor.

## Color

Warm near-black backgrounds, parchment text, gold brand (`--color-brand-*` in `poe2-theme.css`,
`--brand` in the editor). Item labels keep the filter's own colors. No other accent colors.

## Voice

First person singular ("I"), never "we". Short, plain sentences. No invented numbers or dates.

## Art

Our own art: canvas grounds, labels, map icons, our class symbols, the PoE2 Filters logo. No game
screenshots or game audio.

One exception, decided by Mohamed (2026-12-07): **item pictures** are GGG's own item art, shown on
the website only, for display. They are hotlinked from GGG's CDN (`https://web.poecdn.com/gen/image/...`)
using the paths GGG's own public trade data lists (`pathofexile.com/api/trade2/data/static`, read daily into R2 `art/icons.json` by `cloud/src/art/icons.ts`, served by `GET /api/icons`). Never use third-party sites such as the price source (Eldin, 2026-12-07).
Never copy, re-host or bundle them. Use `artUrl()` / `useArt()` from `web/src/lib/item-art.ts`; when a
picture is missing or fails to load, show nothing (our drawn label and map icon stay). They never go into
a .filter (filters can't carry images), so nothing changes in the game. Credit: "Item art © Grinding Gear
Games, shown with thanks" in the footer and on /about#credits. CSP allows `img-src https://web.poecdn.com`.

## Preview scene

One component everywhere (`web/src/components/poe2/loot-preview.tsx`, shown in the editor
through `/embed/preview`): pile layout (default, labels clustered around the player like the
game) or stacked rows (always on phones), beams, minimap, Hold Alt. The scene is one framed unit:
lit, painted ground (`cloud/src/filter/ground.ts`, a height map lit from the top left plus drawn
debris) seen at the game's camera angle, a pool of light where the loot lies (no character, per Mohamed: labels use the whole middle), drifting mist,
motes for each area (dust, leaves, sand, snow, spores, embers), and beams with a ground flare. Under
it, one bar: area tiles on the left, option chips on the right. Motion stops for
prefers-reduced-motion.

Loot: a Loot row above the scene (`FilterPreview drop={useDrop()}`) picks "Every tier" (one item
per tier of the filter) or a random drop (`cloud/src/filter/loot.ts`, `rollLoot`) for a typical area,
a boss kill or a juiced map, weighted by the stage's area level; **New drop** rolls the preset again. The gilded **Random loot** button is a separate generator: every press gives a fully random pile (any kind of item, any tier, 18 to 60 drops). The
items are real: the filter's own tier lists, NeverSink's gear bases and early bases for the campaign.
