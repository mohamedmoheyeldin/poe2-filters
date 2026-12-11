# Privacy and Safety

PoE2 Filters is private by design: no account, no ads, no trackers. This page lists exactly what the website and the app do, so you don't have to take that on trust.

## The desktop app

| Question | Answer |
|---|---|
| What does it connect to? | Only **poe2filters.com** (filters) and **GitHub** (its own updates). |
| Does it talk to Grinding Gear Games' servers? | Never. The app contains no GGG credentials, and a test checks that on every build. |
| Does it need an account? | No. No sign-in here, and no Path of Exile sign-in. |
| What does it send? | Requests for the newest version of the filters you added. No personal data, no analytics. |
| What does it write? | Filter files (and optional sound files) in your game's filter folder, plus its own settings in your user config folder. |
| What does it remove? | Only files it installed itself. |

## Adaptive Filtering

Adaptive Filtering is off until you turn it on. While it's off, the game's log isn't read at all.

When it's on, the app:

- **Reads** the log file the game writes by itself (`Client.txt`): the level of each area you enter, and your class and level when you level up.
- **Writes** only its own filter file in your filter folder.
- **Never** presses keys, clicks or types in the game, never reads game memory or your screen, and never changes game files.
- **Never uploads** anything about your characters. The log is read on your computer and stays there.

That is also why you press Reload yourself: an app that pressed it for you would be sending input to the game, which Grinding Gear Games' rules for third-party tools don't allow. Full detail: [Adaptive Filtering](Adaptive-Filtering).

## Updates you can trust

- The app updates itself, and only installs an update whose signature matches the key built into the app.
- Every release is built by GitHub Actions from the public source in this repository.
- The Windows installer is not code signed yet, which is why SmartScreen shows a warning on first install. See [Install the Desktop App](Install-the-Desktop-App#why-windows-shows-that-warning).

## The website

- No account is needed to browse, preview, edit, download or share a filter.
- No ads, no third-party trackers and no tracking cookies.
- The full policy is at [poe2filters.com/privacy](https://poe2filters.com/privacy).

## Open source

Every line of the website and the app is in [this repository](https://github.com/mohamedmoheyeldin/poe2-filters). If you find a security problem, please report it privately as described in [SECURITY.md](https://github.com/mohamedmoheyeldin/poe2-filters/blob/main/SECURITY.md).
