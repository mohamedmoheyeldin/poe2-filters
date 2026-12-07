# Tokens

Source: [`design/tokens/`](../../design/tokens), in the
[W3C Design Tokens format 2025.10](https://www.designtokens.org/tr/2025.10/) (`$value`, `$type`,
`$description`, `{alias}` references, `$extensions`). Any tool that reads that format (Style
Dictionary 5, Tokens Studio, Figma variables importers) can read these files.

## Three tiers

| Tier | File | What it holds | Who uses it |
|---|---|---|---|
| **Primitive** | `primitive.tokens.json` | Raw palette ramps (`color.neutral.950`), typefaces, the size scale in px, line heights, weights, the 4px space scale, corner sizes, durations, easings | Only other tokens |
| **Semantic** | `semantic.tokens.json` | What a value is *for*: `role.bg`, `role.text-2`, `status.error-text`, `fs.body`, `type.h2`, `radius.panel`, `motion.duration` | Pages and components |
| **Component** | `component.tokens.json` | One piece's own values: `panel.pad`, `control.h`, `header.h`, `print.paper`, `share.w`, and the desktop app's tier `app.*` | That piece |

A semantic token points at a primitive; a component token points at a semantic token where it can.
So changing `color.brand.500` changes every role that uses it, and changing `role.surface` changes
every box, without touching a page.

## Names

The CSS name is `--p2-` plus the token's path joined with `-`, so `space.4` is `--p2-space-4` and
`control.h-sm` is `--p2-control-h-sm`. Two groups leave their own name out, so the names stay short
and match what pages already use:

- `color.*` ramps: `color.brand.500` is `--p2-brand-500`.
- `role`, `status`, `effect`, `layout`, `motion`, `neversink`: `role.text-2` is `--p2-text-2`.

(The group sets `"$extensions": { "com.poe2filters": { "omitFromName": true } }`.) A token can
also set its own `cssName`. The build fails if two tokens would get the same CSS name.

## Types used

`color` (sRGB with `hex`, optional `alpha`), `dimension` (`px` or `em`), `duration`, `number`,
`fontFamily`, `fontWeight`, `cubicBezier`, `shadow` (one or a list), `gradient` (top to bottom by default; `com.poe2filters.angle` such as `"90deg"` turns it, and
`com.poe2filters.radial`, such as `"ellipse at top"`, makes it radial), and `typography` (written as a CSS `font`
shorthand: `font: var(--p2-type-body)`; set `letter-spacing` from the matching `--p2-track-*`).

## Build

```sh
node design/build-tokens.mjs           # write the outputs
node design/build-tokens.mjs --check   # CI: fail if out of date, a reference is broken, or contrast drops
node design/wireframes.mjs             # redraw the flow wireframes (cloud/public/img/design/)
```

No dependencies. Outputs, never edited by hand:

| File | Read by |
|---|---|
| `cloud/public/tokens.css` | Every site page: React pages import it (`web/src/styles/globals.css`, where `poe2-theme.css` maps Tailwind's names onto it), and the editor, dashboard and plain pages link `/tokens.css` |
| `ui/tokens.css` | The desktop app (`ui/index.html`, before `style.css`) |
| `web/src/generated/tokens.json` | The `/design` page: every token with its CSS name, value, alias, resolved value, description and the tokens that use it, plus the contrast results |

References stay live in the CSS (`--p2-text-2: var(--p2-neutral-300)`), so a page can override a
role for one area (print does this) and everything built on it follows.

## Contrast checks

The semantic file lists every text/background pair the site uses, with its minimum
(`$extensions.com.poe2filters.contrast`: `[text, background, minimum, use, known issue?]`). The build
measures each one (WCAG 2.2; a see-through colour is blended over its background first) and fails
below the minimum. A pair with a fifth item, a note, is a known issue: it's reported and shown on
`/design` but doesn't fail the build. Today two are (the primary button label; see
[color.md](color.md#known-issues)).

## Adding a token, step by step

1. Look for one that already does the job on `/design` › Every token (search by value or use).
2. If the value is new, add it to the primitive ramp or scale first.
3. Add the semantic or component token that says what it's for, pointing at the primitive, with a
   one-line `$description`.
4. If it's a text colour, add its pairs to the contrast list.
5. Run the build, use `var(--p2-…)` in the page, and commit the JSON with the generated files.
