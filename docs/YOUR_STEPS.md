# Your Steps, In Order (owner)

## Project health: steps only you can do (December 10, 2026)

Short list first, details below. None of these is urgent for the site to keep working; each one
switches something on.

| # | Step | Where | Switches on |
|---|---|---|---|
| 1 | Require the new checks on `main` and protect `dev` | GitHub > Settings > Rules | Nothing merges with a failing check; `dev` can't be deleted |
| 2 | Turn on Dependabot alerts and security updates | GitHub > Settings > Advanced Security | Security fixes arrive as pull requests |
| 3 | Windows signing (on hold: SignPath declined, reapply later) | signpath.io, then GitHub variables and secrets | Signed Windows installers, no SmartScreen warning |
| 4 | Add the Apple secrets | GitHub > Settings > Secrets | Signed and notarized Mac app, no "Open Anyway" |
| 5 | Turn on Early Hints | Cloudflare > Speed > Optimization | Faster first paint (free) |
| 6 | Test the `.msi` hand-over once | A Windows PC | Lets the `.msi` be dropped completely later |

### 1. Branch rules

GitHub > repository > Settings > Rules > Rulesets.

- [ ] Open the ruleset **Main Branch** > *Require status checks to pass* > add: `Site quality`
      and `Quick checks` (next to the existing `Cloud tests` and `App tests`). Not `Secret scan`
      or `Dependency audit`: the secret scan is part of `Quick checks`, and the audit only runs
      when a dependency changes, so a pull request without one would wait forever.
      Add them only after this work is on `main`, or pull requests into `main` will wait forever
      for checks that don't exist there yet.
- [ ] New ruleset **Dev Branch**: target branch `dev`, enforcement Active. Tick *Restrict
      deletions* and *Block force pushes*, and *Require status checks to pass* with `Cloud tests`,
      `App tests`, `Site quality`, `Quick checks`. Leave *Require a pull request*
      off if you still want to push small things to `dev` directly.
- [ ] Settings > General > Pull Requests: leave *Allow auto-merge* off. Dependabot's minor and
      patch updates are merged by `.github/workflows/dependabot-automerge.yml`, which checks every
      check itself.

### 2. Dependabot security updates

GitHub > Settings > Advanced Security (called "Code security" on some accounts):

- [ ] *Dependency graph*: on. *Dependabot alerts*: on. *Dependabot security updates*: on.
- [ ] *Grouped security updates*: on (the groups are already in `.github/dependabot.yml`).

This could not be checked from the build machine, so look even if you think it is on.

### 3. Windows code signing (SignPath)

SignPath Foundation declined the application on December 10, 2026 (not enough public visibility yet);
it can be sent again later. Until then Windows builds stay unsigned. If a later application is approved, follow
`SECRETS.md` sections 4 and 5: the repository variable `SIGNPATH_ORGANIZATION_ID` and the secret
`SIGNPATH_API_TOKEN`. The release workflow is already prepared and stays unsigned until both exist.
After the first signed release: remove the "Run anyway" hint from `/desktop`, the README and the
release text.

### 4. macOS signing and notarization

GitHub > Settings > Secrets and variables > Actions, six secrets (details in `SECRETS.md`):
`APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`,
`APPLE_PASSWORD` (an app-specific password), `APPLE_TEAM_ID`. Without them the Mac app is built
exactly as today (ad-hoc signature, "Open Anyway" on first start).

### 5. Cloudflare Early Hints (free)

Cloudflare dashboard > poe2filters.com > Speed > Optimization > Content Optimization > *Early
Hints*: on. Leave *Rocket Loader* off (it rewrites scripts, which breaks the site's security
policy and React). *Polish* is a paid feature and isn't needed: the site's pictures are already
WebP and sized in the build.

### 6. One Windows test, so the `.msi` can go

On a Windows PC that doesn't matter: install an older version with the `.msi`, then run the newest
`-setup.exe`. If the app ends up installed once (Settings > Apps shows a single "PoE2 Filter"),
starts, and kept its settings, tell Claude: the `.msi` can then be removed from releases for good.

### Costs

Nothing here costs money. GitHub Actions is free without limit for a public repository on
standard runners; if the repository ever becomes private, the App tests (macOS minutes count
ten times) and Site quality would use the 2,000 free minutes quickly. Cloudflare stays on the
free plan: the new checks run on GitHub against a local copy and make no request to the live
site. SignPath is free for open source. The Apple Developer account is the one paid item
(99 USD a year), and you already have it.

---

## Earlier steps (from the first setup)

> **Secrets:** every secret (app update signing, Cloudflare, GGG), where it lives and the exact
> command to set it is in [SECRETS.md](SECRETS.md). Pending right now: the two app-signing secrets
> (needed before releasing v0.2.0).

Claude Code does the coding. These are the things only you can do.

## Now
1. **Pick the product name** (`<AppName>`) and the **domain**: a subdomain of a domain on Cloudflare DNS, or a new domain from Cloudflare Registrar. The domain goes into the GGG application, so lock it in first.
2. **Create a Cloudflare account** (free) and add the domain to it.
3. **Create a GitHub fine-grained token** (read-only, public repos) for the rule updates checks.
4. On your PC: install Node.js LTS, then run `npx wrangler login` once.
5. Put the 4 docs in `C:\Projects\poe2-filter\docs\`, open Claude Code in that folder, and paste `CLAUDE_CODE_PROMPT.md`.
6. Approve Claude Code's plan, and let it build phases 1–7 against the mocks.

## When the website is live on staging
7. Generate the two keys and paste the secrets (`TOKEN_KEY_V1`, `SESSION_PEPPER`, `GITHUB_TOKEN`). The commands are in CLOUDFLARE_SETUP.md §5.
8. Review `/privacy` and `/terms` and adjust the wording if you like.
9. **Apply to GGG** using GGG_COMMUNICATION.md §3. Registration is paused as of Dec 6, 2026, so send it now anyway, and keep checking the developer page.

## When GGG approves
10. Paste `GGG_CLIENT_ID` (config) and `GGG_CLIENT_SECRET` (secret) into staging, connect your own PoE account, and tell Claude Code to run the real-account tests.
11. Deploy prod, test with a couple of friends (including one console player), then announce.
12. Before a few thousand users, email GGG with real numbers and ask for higher limits.

## Things to decide (Claude Code will ask)
- Product name + domain
- Default filter cap until it's measured (spec default: 10)
- Whether the website should support the same features as the app for console-only players (spec: yes)
