# PoE2 Filters design system

How poe2filters.com and the desktop app look, sound and behave, and why. It has three parts:

1. **Tokens**: every colour, size, font, corner, shadow and timing, in
   [`design/tokens/`](../../design/tokens) (W3C Design Tokens format, 2025.10). One build turns them
   into the CSS the site and the app read. → [tokens.md](tokens.md)
2. **This guide**: the rules for using them, one page per subject (below).
3. **The living reference** at [`/design`](https://poe2filters.com/design): every token, type style,
   colour pair, component, do/don't and flow, read from the same tokens so it can't drift.
   [`/design-system`](https://poe2filters.com/design-system) is the component workbench: every
   piece in every state.

[`docs/DESIGN-RULES.md`](../DESIGN-RULES.md) is the short checklist; this guide is the why behind it.

## Pages of this guide

| Page | What's in it |
|---|---|
| [Principles](#principles) | The six rules everything is checked against |
| [tokens.md](tokens.md) | The three tiers, naming, how to add or change a token, the build and its checks |
| [color.md](color.md) | Palette rationale, roles, contrast table, colour-blind safety, game colours |
| [typography.md](typography.md) | Typefaces, the type scale, line lengths, numbers, the item-label face |
| [web.md](web.md) | Layout grid, page anatomy, components, states (empty, loading, error), motion, accessibility |
| [flows.md](flows.md) | The key journeys as wireframes, and what each screen must do |
| [brand.md](brand.md) | The story, voice, naming, logo use, imagery, credit |
| [print.md](print.md) | Print styles and the shareable filter card |
| [app.md](app.md) | How the system applies to the desktop app, and the plan to converge |

## Principles

1. **Loot first.** The player's items are the brightest thing on any screen. The site stays warm and
   dark so labels, beams and icons carry the colour. Game colours never decorate the interface.
2. **One minute to a good filter.** Every view has one primary action and sensible defaults. A new
   player gets a filter without reading anything; an expert can still tune every rule (Simple and
   Advanced modes in the editor).
3. **Show, then tell.** Preview before download; before and after for every change. A picture of the
   loot beats a paragraph about it.
4. **Credit travels with the filter.** NeverSink's name, the base a filter was forked from and the
   player who made it stay visible wherever the filter goes, including link previews and print.
5. **Calm, then delightful.** Quiet layouts, strong hierarchy and one gold accent. Motion is short
   and purposeful. Atmosphere (warm glow, embers, parchment) lives in page headers, the home hero and
   empty states, never behind text people need to read.
6. **Everyone can use it.** WCAG 2.2 AA contrast (checked on every build), full keyboard use, visible
   focus, reduced motion respected, and no meaning carried by colour alone.

When two principles pull apart, the earlier one wins.

## Changing the system

- A new value or a changed value: edit the JSON in `design/tokens/`, run
  `node design/build-tokens.mjs`, commit the JSON and the generated files together. CI runs
  `node design/build-tokens.mjs --check` and fails if they differ or a contrast pair drops below its
  minimum.
- A new rule, or breaking one: change this guide first, with Eldin's OK (DESIGN-RULES says the same).
- A new component: build it from existing tokens and pieces, add it to `/design-system` in its
  states, and to `/design` if other pages should reuse it.

## References this was built from

- [Design Tokens Format Module 2025.10](https://www.designtokens.org/tr/2025.10/) (W3C community group, first stable version)
- [dtg-examples](https://github.com/awesome-design-tokens/dtg-examples): open token sets in the same format
- [Documenting design tokens](https://dbanks.design/blog/documenting-design-tokens/) (Danny Banks): names
  per platform, aliases with their resolved values, descriptions, copy buttons, search, reverse lookups,
  contrast pairs, a link to edit the source. `/design` does each of these.
- [Figma design system examples](https://www.figma.com/resource-library/design-system-examples/): the
  shape of a public system (principles first, foundations, components, patterns).
