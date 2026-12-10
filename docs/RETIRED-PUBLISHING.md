# Retired: publishing, publisher profiles, ratings, reports and top lists

**Retired on December 10, 2026**, at the owner's request. poe2filters.com now offers one collection:
the filters made by poe2filters.com, kept up to date, with new ones added over time. Players can
still customize any of them in the editor, save the result to the game folder, and pass it on with
a share link.

This page records what was removed and how to bring it back, so nothing has to be rediscovered.

## What was removed

| Part | What it was | Where it lived |
| --- | --- | --- |
| Publish page | `/publish`: put an editor filter on the public list | `web/src/pages/publish.tsx` |
| Publisher profiles | `/publisher`, `/p/<id>`: a name, an avatar and a secret key (`p2fk_…`), no account | `web/src/pages/publisher-me.tsx`, `publisher.tsx`, `web/src/lib/publisher.ts`, `cloud/src/community/publishers.ts`, migration 0010 |
| Community list | "Shared by players" on `/filters` and in the desktop app | `web/src/pages/filters.tsx`, `ui/app.js` |
| Ratings and reports | Stars, the report button, the admin reports queue | `cloud/src/community/routes.ts`, `cloud/src/admin/routes.ts`, `web/src/components/poe2/community.tsx` |
| Community updates | "Who can update this filter", suggestions, restore, block | `cloud/src/community/updates.ts`, `web/src/components/poe2/filter-updates.tsx`, `community-update.tsx`, `update-policy.tsx` |
| Top lists | `/charts`, the nav item, the home page "Top community filters" section | `web/src/pages/charts.tsx`, `cloud/src/community/charts.ts` |
| Editor | "Publish to the community", the gallery, community modules, the skin gallery, the publisher panel in Settings | `cloud/src/editor/main.ts`, `views/gallery.ts`, `views/advanced.ts`, `views/cosmetic.ts`, `views/settings.ts` |
| Desktop app | The "Publisher key" setting and the "Players" filter group | `ui/index.html`, `ui/app.js`, `src-tauri/src/cloud.rs`, `src-tauri/src/main.rs` |
| Local seed | `npm run dev:seed` (made sample publishers and community filters) | `cloud/scripts/dev-seed.mjs` |

The last commit that still has all of it is `c08742b` on `dev`. Read any file as it was with
`git show c08742b:<path>`.

## What happens to old links and data

- `/publish`, `/publisher`, `/charts` and `/p/<id>` send visitors to `/filters` (a permanent redirect).
- A page of a filter a player published (`/f/<id>`) says the filter is no longer available and points
  to the collection. The desktop app keeps the last file it installed for such a filter.
- The retired API routes (`/api/publish`, `/api/publishers/*`, `/api/charts`, `/api/my-filters`,
  rating, report, settings, suggestions and so on) answer `410` with the code `retired`.
- **No data was deleted.** Migration `0016_retire_publishing.sql` marks every community filter as
  removed (with a dated note in `attention`), closes open suggestions and reports, and empties the
  top lists table. The tables `publishers`, `ratings`, `reports`, `filter_suggestions` and
  `filter_blocks` stay in place, unused. Filter files stay in R2.
- A person who wants an old publisher profile deleted can ask by email, as the privacy page says.
- A publisher key that the desktop app saved in the system keychain is no longer read. It stays
  there until the player removes it by hand (entry `publisher-key` of the app's keychain service).

## What stayed

- The site's own filters use the same `filters` table and the same rebuild pipeline
  (`cloud/src/community/publish.ts`, `listed.ts`, `unbuilt.ts`), so the `community/` folder still
  exists. Popularity (weekly downloads, used to sort the list) is `cloud/src/community/popularity.ts`.
- Share links, backups, version history of the site's own filters, and the editor.
- The Turnstile settings (`TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET`) and their content security
  policy switch. Nothing uses them now; they stay off.

## Bringing it back

1. Restore the files listed above from `c08742b`, and the routes in `cloud/src/routes/api.ts`,
   `cloud/src/index.ts` (`REACT_ROUTES`, remove the paths from `RETIRED_PAGES`), `cloud/src/seo.ts`
   and `web/src/main.tsx`.
2. Write a new migration that sets `status = 'live'` again for the rows whose `attention` starts
   with `retired 2026-12-10`, if the old filters should return.
3. Put the text back in the six language files under `web/src/i18n/`.
4. Turn Turnstile on before opening publishing to everyone (see `docs/RELEASE.md`).
