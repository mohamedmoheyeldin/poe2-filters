# The desktop app: PoE2 Filter

A small app for **Windows, macOS and Linux** that installs loot filters into the game
folder and keeps them up to date. It looks like the website and has three pages: **Filters**, **Settings**
and **About & updates**. What changed in each version: [/desktop/whats-new](https://poe2filters.com/desktop/whats-new).

- **Any filter from poe2filters.com**: the site's own filters and share links from the
  editor. Every filter you install is kept up to date for you.
- **Install with the app**: the site's button opens a `poe2filters://install` link. The app
  registers that link (installers, plus `register_all` on every start on Windows and Linux so an
  AppImage or a moved app still works), the running copy receives it (single-instance with the
  `deep-link` feature), checks every part strictly (`src-tauri/src/deeplink.rs`: two forms only,
  `filter=<id>` or `f=<share code>[&auto=1&cls=<class>[&level=0-6]]`, max 30,000 characters,
  unknown parts ignored, anything else refused) and asks in the window before installing. The
  site's side is `cloud/src/shared/app-link.ts` (button hidden on phones, tablets, consoles and
  Chromebooks). Keep the two in step.
- **Adaptive Filtering (Beta)**: pick a filter once and the app keeps it fitted to your level and your class as you play (Level Awareness, Class Awareness, Adaptive Intensity, Always Show Valuables, Why Hidden, Reload Alert). It only reads the game's log and writes its own filter file; you press Reload in the game. [How it works](https://poe2filters.com/adaptive).

Settings:

1. **Game filter folder**: found automatically
2. **When you close the window**: keep running in the background (recommended) or quit completely
3. **When your computer starts**: start by itself after a restart, in the background (on by default)
4. **Updates**: only when you click, at login, every 3 hours, daily or weekly
   - **Notify me**: a system notification when a background update changed filters
   - **Keep my edits**: never overwrite or remove a filter file you changed in the game folder

Then click **Install**. The app lists the exact names to pick in game
(*Options → Game → Item Filter*). Click a name to copy it.

A **Remove everything**
button deletes the installed filters, stops automatic updates and clears the app's settings.
The app **updates itself**: it checks GitHub Releases when it starts and every 24 hours, and offers
*Update & restart*. It only installs an update whose signature matches the key built into the app.
Your settings and the filters in your game folder stay exactly as they are.

**Path of Exile account sync** (filters on your account for any PC, Xbox and PlayStation) is built but
switched off until Grinding Gear Games approves the application. Design: [docs/CLOUD_SYNC_SPEC.md](CLOUD_SYNC_SPEC.md).

Download it from [poe2filters.com/desktop](https://poe2filters.com/desktop) or the latest
[release](https://github.com/mohamedmoheyeldin/poe2filters.com/releases/latest).

## Where the filters go

| System | Folder |
|---|---|
| Windows | `Documents\My Games\Path of Exile 2` (follows OneDrive-redirected Documents) |
| Linux (Steam / Proton) | `<Steam library>/steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games/Path of Exile 2` (all Steam libraries, including Flatpak and Snap Steam) |
| Linux (native) and macOS | `~/Documents/My Games/Path of Exile 2`, on macOS also `~/Library/Application Support/Path of Exile 2` |

If it isn't found, start the game once, or use **Choose…**. The folder button in
*Options → Game → Item Filter* shows the folder the game really uses.

## How updating works

- The app asks poe2filters.com for the newest version of each filter you added (one tiny request each)
  and **downloads only what changed**.
  A filter that was deleted or edited in the game folder gets restored.
- It only ever removes files **it installed itself** (for example after you take a filter off your list).
  Your own filters are never touched.
- With **Keep my edits** on, the app remembers the exact version of each file it wrote. If the
  file in the game folder is different, you edited it, so it's left alone (and listed as kept).
  A deleted file is still restored.
- The app **starts with your computer** (Settings › *When your computer starts*, on by default), straight
  into the background with no window: an icon next to the clock, a few MB of memory. It wakes every
  15 minutes and updates only when your schedule says it's due.
  On Windows this is a `Run` registry entry, on macOS a LaunchAgent, on Linux an autostart `.desktop` file.
  The app checks the entry every time it starts and puts it back if it went missing. Turning off
  *Start when my computer starts* or *Keep running in the background* removes it.
- If an update lands while the game is open, re-select the filter in the options to load it.

Settings and state are stored in the user's config folder under `poe2-filter-updater`
(`%APPDATA%`, `~/Library/Application Support`, `~/.config`).
