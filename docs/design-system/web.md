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
3. **Sections** (`Section`): left-aligned h2, a one-line lead, then content. A line between sections.
4. **Panels** (`Panel`, `Disclosure`, `LinkCards`): the only box. 12px corners, 1px `line` border,
   `surface` background, 20px padding.
5. **Footer**: the same everywhere, with NeverSink's credit and the not-affiliated line.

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

All of them in every state: `/design-system`. The reusable ones with guidance: `/design`.

## States

Every view that loads or lists something designs all four:

- **Loading**: a skeleton in the shape of what's coming (`FilterCardSkeleton`), never a bare spinner
  for more than a moment. No layout jump when content arrives.
- **Empty**: say what would be here, why it's empty, and one action ("No filters match. Clear the
  search"). Empty states may carry atmosphere (a drawn illustration, embers).
- **Error**: what happened in plain words, whether anything was lost, and what to do. Never a code
  alone. Uses `status.error-text` with an icon.
- **Success**: confirm in place ("Saved"), then get out of the way.

## Motion

- One timing: `--p2-duration` (180ms) with `--p2-ease` (a quick start, gentle stop) for hovers,
  opens and state changes. Larger reveals (story rows on the home page) may take up to 700ms.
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
- Never colour alone; see [color.md](color.md#colour-blind-safety).
