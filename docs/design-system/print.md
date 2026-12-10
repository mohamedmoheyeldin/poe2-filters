# Print and sharing

## Printing any page

`web/src/styles/globals.css` has one `@media print` block for every React page:

- **Ink on paper.** The color roles are re-pointed to the print tier (`print.paper` white,
  `print.ink` neutral 950, `print.ink-2` neutral 600, `print.rule` neutral 200, `print.accent`
  brand 700, a gold dark enough to survive a grayscale printer). Because the CSS keeps its
  references live, every page follows without its own print rules.
- **Loot keeps its colors.** Anything with its own inline colors (item labels, swatches,
  previews) or the class `p2-keep-colour` prints as it looks, with `print-color-adjust: exact`.
  That is the filter; printing it gray would be wrong.
- **Chrome is left off**: the site header, menus, buttons and the skip link. The footer's credit
  and not-affiliated line stay.
- **Links show where they go**: `(poe2filters.com/filters)` after the text.
- **Nothing splits**: boxes, cards, figures and table rows don't break across pages; headings stay
  with what follows them. Page margins are 16 × 14mm.

The editor (`cloud/public/editor.css`) keeps its own print handling for now; it can adopt the same
roles when it next changes.

## The filter card

`FilterPrintCard` (`web/src/components/poe2/filter-print-card.tsx`) puts one filter on one card:

- Kicker "PoE2 Filters", the filter's name in Cinzel, "by" its author, and its credit line
  ("Forked from the base's Regular" or "From the base filter"). **The credit is never optional.**
- Its tags (class, ascendancy, purpose, strictness).
- Three item labels in the filter's own look, on the page color, so you can see its style.
- The short address to get it, and "Free, and kept up to date."

Uses:

1. **On paper**: print a filter page, or the card alone, for a stream desk or a guide.
2. **Link previews (planned)**: the same layout at `share.w` × `share.h` (1200 × 630) as the
   `og:image` for `/f/<slug>`, drawn by the Worker so every shared link shows the filter's own
   labels. The layout is fixed here first so the image and the card stay the same.
3. **Stream overlays and guides**: the card on its own, at any width from 320px.

Rules for anything shareable: the logo emblem small in a corner, the author and credit always
present, never a game screenshot as the background, and the address in mono so it can be typed.
