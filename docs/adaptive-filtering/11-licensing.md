# 11 · Licensing

Eldin's final decision (2026-12-10 05:43 UTC), replacing MIT going forward. A lawyer should review all of it,
especially the proprietary license.

| Part | License | Where |
|---|---|---|
| Adaptive engine (detection, Level Awareness, Class Awareness, Adaptive Intensity, character switching, the decisions behind Why Hidden and the Reload Alert) and data packs | Proprietary, source-available, all rights reserved, exclusive to Mohamed Moheyeldin | `src-tauri/adaptive/LICENSE`, `data/adaptive/LICENSE`, header in every file |
| Everything else (app shell and UI, website, cloud, editor, scripts, docs) | Apache License 2.0 + `NOTICE` | root `LICENSE` (standard text with one line on top excluding the engine folders), `NOTICE` |
| Filters (the files the site and app produce from the project's own rules and looks, and the examples in `filters/`) | CC BY 4.0, credit "poe2filters.com by Mohamed Moheyeldin" | `filters/LICENSE`, notice inside every generated filter (`cloud/src/filter/header.ts`) |

- Versions released before this change (up to app 0.7.0 / site Beta V5, including the earlier "Match my character"
  code) stay under MIT for anyone who has them. The new licenses apply from this release.
- Contributions: Apache 2.0 inbound = outbound, except the engine folders (no outside contributions without Eldin's
  approval and a written assignment or license).
- Supporting files: `LICENSING.md`, README "License & credit", `THIRD_PARTY_NOTICES.md`, `CONTRIBUTING.md`, footer and
  About line.
- The website's live preview needs the decision logic in the browser. To keep the boundary, the preview is a small
  demonstration with fixed sample outcomes written for the page (`web/src/lib/adaptive-demo.ts`, Apache); it does not
  contain the engine or the pack.

## Authors in the history (checked 2026-12-10, `git log`)

| Author | Commits | Note |
|---|---|---|
| Mohamed Moheyeldin (three name/email forms) | 150 | owner |
| Claude (AI assistant, on Eldin's instructions) | 121 | work made for the owner; no separate rights claimed |
| dependabot[bot] | 5 | version bumps only |

No human contributor other than the owner. No merged PR from an outside account.

## RULE 6 audit

Searched the whole tree for "neversink" (case-insensitive) on 2026-12-10:

| Where | What | Verdict |
|---|---|---|
| `cloud/migrations/0015_own_filters_only.sql` | removes his filters from the database | keep (applied migration) |
| `cloud/src/filter/template.ts` `RETIRED_LOOK`, `src-tauri` settings migration | old stored value → Emberforge | keep (migration) |
| `cloud/test/*` (8 tests) | guard that the name never comes back in output | keep (guards) |
| `docs/research/`, research notes here | study notes | keep |
| `docs/STATUS.md`, `DECISIONS.md`, old changelog lines ("the base filter … credited to him") | history wording | left as history; STATUS updated |

Filters: all rules come from `cloud/src/filter/own/rules.ts` + `dictionary.ts`, looks from `look.ts`/`looks-more.ts`.
**To flag for Eldin (not silently kept):** the docs say the editor layout and the pile preview were "modeled on"
another site (layout ideas, own code and art), and the strictness names (Soft … Uber Plus Strict) are the names
the wider filter community uses. Neither is copied text or filter content, but both are derived ideas.
