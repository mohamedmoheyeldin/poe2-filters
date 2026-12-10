# Flows and wireframes

Low-fidelity wireframes of the journeys that matter most. They're drawn from data in
[`design/wireframes.mjs`](../../design/wireframes.mjs) (edit a box there, run
`node design/wireframes.mjs`), and shown on `/design` › Flows. The live pages are the working
prototype of each flow: test a change there, on a branch, before it ships.

## Get a filter (a new player, under a minute)

![Get a filter](../../cloud/public/img/design/flow-get-a-filter.svg)

1. **Home**: one promise and one gold button. The live loot preview proves it before any words do.
2. **Editor, Simple mode**: three choices (game stage, strictness, class), each with a default, so
   "Download" works straight away. The preview updates as you pick.
3. **Preview**: loot on the ground with beams, labels and Hold Alt; "what changed" next to it.
4. **Done**: where the file goes, step by step, with the folder path to copy, and the desktop app as
   the way to keep it fresh.

Success: a first-time player downloads a filter without opening Advanced mode or reading help.

## Find, customize and save

![Find, customize and save](../../cloud/public/img/design/flow-browse-and-share.svg)

1. **Filters**: every filter is made by poe2filters.com; search by look, class and strictness.
2. **A filter**: preview, its look and strictness, the list of changes, its version history.
   One primary action: Download. Customize is secondary.
3. **Customize**: the editor opens on that filter, in the mode the player last used.
4. **Save**: to the game folder, as a file, or as a share link. (Publishing to the site was
   retired on 2026-12-10: [RETIRED-PUBLISHING.md](../RETIRED-PUBLISHING.md).)

## Stay up to date with the desktop app

![Desktop app](../../cloud/public/img/design/flow-desktop-app.svg)

1. **First run**: finds the game's filter folder itself; the player only picks a filter.
2. **Installed**: one line on what happened and when it last checked.
3. **An update**: quiet, never a pop-up mid-map. Player changes are re-applied; anything that no
   longer fits is listed for review.

## Page anatomy

![Page anatomy](../../cloud/public/img/design/flow-page-anatomy.svg)

Header, PageHeader (kicker, h1, lead, actions), stacked Sections each with an h2 and a lead, Panels,
footer. See [web.md](web.md#page-anatomy).
