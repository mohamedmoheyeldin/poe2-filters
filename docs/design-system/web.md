# Web design

## Layout

- **Full width, stacked sections.** Pages use the full window with side padding `--p2-gutter`
  (16px) on phones and `--p2-gutter-wide` (32px) from 768px. Reading text is capped at `max-w-3xl`.
- **4px grid.** All spacing is a `--p2-space-*` step (4, 8, 12, 16, 20, 24, 32, 48, 64). Inside a
  box 20px; between boxes 16px; above and below a section 48px.
- **Breakpoints** (Tailwind): `sm` 640, `md` 768, `lg` 1024, `xl` 1280. Design phone first; at `md`
  the header shows its menu, at `lg` page headers put actions beside the title, at `xl` card grids
  go to three columns.

## Page anatomy

Every page is built the same way (wireframe: [flows.md](flows.md#page-anatomy)):

1. **Site header** (`SiteShell`): logo and name, main menu, one gold "Get a filter".
2. **PageHeader**: warm glow from above, optional gold kicker, one Cinzel h1, one 18px lead line,
   optional actions on the right.
3. **Sections** (`Section`): centered h2 with a gold rule, a one-line lead and any actions, then content. A line between sections.
4. **Panels** (`Panel`, `Disclosure`, `LinkCards`): the only box. 12px corners, 1px `line` border,
   `surface` background, 20px padding.
5. **Footer**: the same everywhere, with NeverSink's credit and the not-affiliated line.

## The forged look

The site's mood: dark stone and worn gold, lit from above, like a good piece of loot on the ground.
All of it is tokens (`effect.*`, `panel.*`, `title.*`) and classes in
`web/src/styles/poe2-theme.css`, applied by the shared components, so a page gets it for free:

| Piece | Class | Where | What it does |
|---|---|---|---|
| Gilded button | `.p2-gild` | `Button` primary | Gold gradient (`--p2-gild`), dark ink, lit top edge, bronze rim, soft glow that grows on hover |
| Forged plate | `.p2-plate` (+ `.p2-plate-link`) | `Panel`, `Disclosure`, `LinkCards`, `FilterCard` | Surface lit slightly from above, gold-tinted 1px border, faint top highlight, soft drop; links lift 2px on hover |
| Lit title band | `.p2-stage`, `.p2-stage-title`, `Embers` | `PageHeader` | Warm light from the top left and a redder one at the right, drifting embers, a gilded title, a gold rule under the band |
| Ornament kicker | `.p2-ornament` | `PageHeader` kicker | The kicker between two short gold rules |
| Section rule | `.p2-h2`, `.p2-section` | `Section` | A short gold rule under each h2; a fading gold line with a small diamond between sections |
| Gilded header | `.p2-header`, `.p2-nav-active` | `SiteShell` | See-through header with a gold hairline; the current page underlined in gold |
| Page light | `.p2-page` | `SiteShell` | A faint gold light at the top of every page |

Rules: atmosphere (embers, glows) only in the title band, the home hero and empty states; never
behind body text. One gilded button per view. Embers stop for reduced motion.

## Components

Use the shared pieces before making anything new:

| Piece | Where | Use |
|---|---|---|
| `SiteShell`, `PageHeader`, `Section`, `Panel`, `Disclosure`, `LinkCards` | `web/src/components/site-shell.tsx` | Every page |
| `Button` (primary, secondary, tertiary, link) | Untitled UI, `components/base/buttons` | One primary per view |
| `Badge`, `SourceBadge`, tag links | `components/base/badges`, `components/poe2/community.tsx` | Tags; NeverSink's own tag |
| `FilterPreview`, `LootPreview`, `ItemLabel` | `components/poe2/` | Every loot preview looks the same |
| `FilterCard`, `FilterCardSkeleton`, `RatingStars`, `DiffView` | `components/poe2/community.tsx` | Lists of filters |
| `FilterPrintCard` | `components/poe2/filter-print-card.tsx` | A filter on one card ([print.md](print.md)) |
| Dropdowns: any plain `<select>` (or `NativeSelect`) | `cloud/src/shared/forged-select.ts`, `cloud/public/forged-select.css` | Opens the site's own dark gold list (grouped headings, keyboard, screen readers, phones), on React pages and in the editor alike. Nothing to import; `data-native-select` opts out |

All of them in every state: `/design-system`. The reusable ones with guidance: `/design`.

## States

Every view that loads or lists something designs all four. The pieces are in
`web/src/components/poe2/states.tsx`: `EmptyPanel` (with our drawn ember sigil), `ErrorPanel` and
`Skeleton` (a slow gold sweep, still for reduced motion).


- **Loading**: a skeleton in the shape of what's coming (`FilterCardSkeleton`), never a bare spinner
  for more than a moment. No layout jump when content arrives.
- **Empty**: say what would be here, why it's empty, and one action ("No filters match. Clear the
  search"). Empty states may carry atmosphere (a drawn illustration, embers).
- **Error**: what happened in plain words, whether anything was lost, and what to do. Never a code
  alone. Uses `status.error-text` with an icon.
- **Success**: confirm in place ("Saved"), then get out of the way.

## Motion

- One timing: `--p2-duration` (180ms) with `--p2-ease` (a quick start, gentle stop) for hovers,
  opens and state changes. Larger reveals use `--p2-duration-slow` (700ms). Embers drift over
  `--p2-duration-drift` (9s).
- Motion explains: a panel opens from where it was clicked, a moved tier item slides to its row.
  Nothing loops behind text.
- **Reduced motion**: everything that moves checks `prefers-reduced-motion` (`motion-reduce:` in
  Tailwind) and becomes an instant change. Beams in previews stay but stop pulsing.

## Accessibility checklist

- Contrast pairs pass on every build ([color.md](color.md#contrast)).
- Everything works by keyboard; focus is always visible (2px `--p2-focus` outline).
- A skip link is the first thing on every page.
- Every image has `alt`, or `alt=""` when it is decoration.
- Form fields have visible labels; errors are tied to their field.
- Touch targets at least 40px tall (`--p2-control-h`), 36px for compact controls.
- Never color alone; see [color.md](color.md#color-blind-safety).
