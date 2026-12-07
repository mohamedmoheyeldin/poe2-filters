# Design rules

Every page (React pages in `web/`, the editor in `cloud/public/editor.*`, the desktop app where it
applies) follows these rules, so the whole site looks like one thing. When a page breaks a rule,
fix the page, not the rule. Changing a rule needs Mohamed's OK, and goes here first.

## Tokens

Every value below comes from the design tokens in [`design/tokens/`](../design/tokens) (W3C Design
Tokens format: primitive, semantic and component tiers). `node design/build-tokens.mjs` turns them
into [`cloud/public/tokens.css`](../cloud/public/tokens.css) (`--p2-*`: fonts, type scale, colours
and their roles, spacing, radii, control sizes, motion) and `ui/tokens.css` for the desktop app.
`tokens.css` is served at `/tokens.css` for the editor and the plain pages, and imported into the
React pages' build, where `web/src/styles/poe2-theme.css` maps Tailwind's names onto it. Change a
value in the JSON, never in a page or in the generated CSS. CI fails if the CSS is out of date or a
text colour drops below its contrast minimum.

The full design system (principles, colour, type, layout, flows, brand, print, the app) is in
[`docs/design-system/`](design-system/README.md); the living reference is `/design`.

React pages build with three shared pieces in `web/src/components/site-shell.tsx`: `PageHeader`
(the title band, also on the home page), `Section` (a full-width section with its h2 and lead), `Panel`
(a box), `Disclosure` (a question that opens, same box) and `LinkCards` (a grid of link Panels,
e.g. About › Credits). Every loot preview is `FilterPreview` in
`web/src/components/poe2/preview-panel.tsx`: optional choice rows (`PreviewChoice`, `StageChoice`)
in a box above the same `LootPreview` scene, so it looks the same on every page.

NeverSink's own filters always carry the **NEVERSINK** tag (`SourceBadge` in
`web/src/components/poe2/community.tsx`, colour `--p2-neversink`). It links to
`/filters?source=neversink`. Don't reuse that colour for anything else.

## Text

| Use | Font | Size | Notes |
|---|---|---|---|
| Page title (h1) | Cinzel, weight 500 | 36px (48px for the home hero) | One per page. Same look as the home hero. |
| Section heading (h2) | Cinzel, weight 500 | 24 to 26px | Centred, with a short gold rule and a lead line under it (Eldin, 2026-12-07). |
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
- Every section starts with a centred heading, a short centred gold rule and a one-line lead (18px, tertiary colour). The page title band is centred too: kicker, h1, lead, then the actions in a row. The header nav sits in the middle of the bar.
- Boxes ("panels") are rounded (12px), with a 1px border in the line colour, on the surface colour.
- Choices (stages, styles, classes, grounds) are picture cards: picture on top, Cinzel name, one
  short line. The chosen one has a gold border and glow.
- The site header and footer are the same on every page, including the editor.

## Colour

Warm near-black backgrounds, parchment text, gold brand (`--color-brand-*` in `poe2-theme.css`,
`--brand` in the editor). Item labels keep the filter's own colours. No other accent colours.

## Voice

First person singular ("I"), never "we". Short, plain sentences. No invented numbers or dates.

## Art

Our own art only: canvas grounds, our class symbols, the PoE2 Filters logo. No game screenshots,
game art or game audio without permission.

## Preview scene

One component everywhere (`web/src/components/poe2/loot-preview.tsx`, shown in the editor
through `/embed/preview`): pile layout (default, labels clustered around the player like the
game) or stacked rows (always on phones), beams, minimap, Hold Alt. The scene is one framed unit:
lit, painted ground (`cloud/src/filter/ground.ts`, a height map lit from the top left plus drawn
debris) seen at the game's camera angle, lantern light around our own hooded exile, drifting mist,
motes for each area (dust, leaves, sand, snow, spores, embers), and beams with a ground flare. Under
it, one bar: area tiles on the left, option chips on the right. Motion stops for
prefers-reduced-motion.
