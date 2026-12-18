# Labels

Every issue and pull request carries a few labels, so the lists on GitHub can be filtered by what
a change is, which part of the project it touches, how urgent it is and where it stands.

The labels are kept as a file, [`.github/labels.json`](../.github/labels.json). GitHub is made the
same as the file by `scripts/labels.mjs` (workflow [`labels.yml`](../.github/workflows/labels.yml)).
To add, rename or recolor a label, change the file in a pull request; don't edit labels on GitHub.

## The groups

| Group | Labels | How many per issue or pull request |
|---|---|---|
| **type:** what it is | `release`, `dependencies`, `security`, `bug`, `feature`, `accessibility`, `performance`, `chore`, `question` | Exactly one |
| **area:** which part | `website`, `app`, `filters`, `adaptive filtering`, `translations`, `ci`, `quality`, `docs` | One or more |
| **priority:** how urgent | `critical`, `high`, `medium`, `low` | At most one, issues mostly |
| **status:** where it stands | `needs triage`, `needs info`, `blocked`, `on hold`, `duplicate`, `invalid`, `wontfix` | Only when it applies |
| For contributors | `good first issue`, `help wanted` | Only when it applies |

Colors: each type has its own color, every area is blue, priorities run from red to green, and
every status is light purple. `good first issue` and `help wanted` keep GitHub's own names, because
GitHub shows issues with those names to people looking for a project to help.

## What happens by itself

- **Pull requests** get their `area:` labels from the files they change, and a `type:` label when
  the branch or the title makes it clear: `release/…` or anything into `main` is a release,
  `dependabot/…` is dependencies, a title starting with "Fix" is a bug, "Add" a feature, and so on.
  The exact rules are the `paths`, `branch`, `base` and `title` entries in the file. Labels are only
  ever added, so one picked by hand stays, and a hand-picked `type:` is never overridden.
- **Dependabot** labels its own pull requests `type: dependencies` plus the area
  ([`.github/dependabot.yml`](../.github/dependabot.yml)).
- **New issues** from the forms start with their type and `status: needs triage`.

## What is done by hand

- If a pull request has no `type:` label after a minute, its title didn't make the type clear:
  pick one.
- Triage of an issue: remove `status: needs triage`, check the type and area, set a priority.
- `status: on hold` for a pull request that is finished but must wait, for example until the
  maintainer has seen it running locally. `status: blocked` when it waits for other work.
- `area: translations` when the change is mainly about another language.

## Commands

```sh
node scripts/labels.mjs check              # the file is well formed
node scripts/labels.mjs sync --dry-run     # what would change on GitHub (needs the gh command, signed in)
node scripts/labels.mjs sync               # make GitHub the same as the file
node scripts/labels.mjs label-pr 123       # label one pull request now
```

Locally, add `--repo mohamedmoheyeldin/poe2filters.com`. A label that is on GitHub but not in the file
is only reported; `sync --prune` deletes such labels.
