# Typography

## Three faces, three jobs

| Face | Token | Job | Why |
|---|---|---|---|
| **Cinzel** | `--p2-font-display` | Page titles, section and box headings, kickers, the wordmark | Roman inscriptional capitals: carved, old-world, close to the game's own headings, without copying them. Only at 18px and up, never for paragraphs. |
| **Inter** | `--p2-font-body` | Everything people read or press | Built for screens, very clear at 14 to 18px, open figures for numbers, many weights. |
| **Alegreya SC** | `--p2-font-label` | In-game item labels inside previews | Closest open font to the game's label face, so a preview looks like the ground. Never interface text. |
| System mono | `--p2-font-mono` | Filter text | `.filter` files are code; columns should line up. |

All three are self-hosted (`cloud/public/fonts/`, SIL Open Font License) with `font-display: swap`.

## Scale

| Style | Token (`font: var(…)`) | Size / line height | Weight | Notes |
|---|---|---|---|---|
| Hero | `--p2-type-hero` | 48 / 1.15 | 500 | Home page only. Tracking `--p2-track-heading` (0.02em) |
| Page title (h1) | `--p2-type-title` | 36 / 1.15 | 500 | One per page, in the PageHeader |
| Section heading (h2) | `--p2-type-h2` | 24 / 1.3 | 500 | Left-aligned, with a lead line under it |
| Box heading (h3) | `--p2-type-h3` | 20 / 1.3 | 500 | In a Panel |
| Body | `--p2-type-body` | **18** / 1.6 | 400 | Every paragraph, list and lead line |
| Interface | `--p2-type-ui` / `--p2-type-button` | 16 / 1.4 | 400 / 600 | Buttons, tabs, inputs, menus |
| Hint | `--p2-type-hint` | 14 / 1.4 | 400 | Captions, fine print, tags |
| Kicker | `--p2-type-kicker` | 12, caps | 500 | Tracking `--p2-track-kicker` (0.2em), gold |
| Filter text | `--p2-type-code` | 14 / 1.6 | 400 | Mono |

Why 18px body: players read this at arm's length, often on a second monitor next to the game, and
the copy is short. 18px at 1.6 reads easily without zooming; it is also the home page lead size, so
every page matches.

In React pages: `text-md` (18), `text-sm` (16), `text-xs` (14), `text-display-*` for headings;
`h1`–`h4` get Cinzel automatically. In plain CSS (editor, print, app): `font: var(--p2-type-body)`.

## Rules

- **Line length** 50 to 75 characters: wrap leads and paragraphs in `max-w-3xl`.
- **Hierarchy by size and face, not by colour or bold.** A heading is Cinzel and larger; body is Inter.
  Don't make body text bold to make it a heading.
- **No all-caps paragraphs.** Caps only for kickers and short tags (NEVERSINK).
- **Numbers**: use tabular figures (`tabular-nums`) in tables, counters and prices so columns line up.
- **Sentence case** for headings, buttons and labels ("Get a filter", not "Get A Filter"). Cinzel
  renders lowercase as small capitals, which keeps headings calm.
- **Minimum 14px**, and only for secondary information.
