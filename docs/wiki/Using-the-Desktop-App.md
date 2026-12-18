The app has three pages: **Filters**, **Settings** and **About & updates**. What changed in each version is on [poe2filters.com/desktop/whats-new](https://poe2filters.com/desktop/whats-new).

## Installing filters

- **Install with the app**: on [poe2filters.com](https://poe2filters.com/filters), press **Install with the app** on a filter (its own page, its options on the Filters page, or the editor's bottom bar). Your browser may ask to open PoE2 Filter: choose Open. The app comes to the front, shows the filter's name and asks before it installs anything. Links set up for [Adaptive Filtering](Adaptive-Filtering) open its setup instead. Nothing happens? Install the app first, open it once, then press the button again.
- **Filters from poe2filters.com**: search or browse every look on the site and add it in one click.
- **Your own filter**: press **Share link** in the [editor](The-Filter-Editor) and paste the link into **Your own filter**. When the filter it started from is updated, your changes are put on top of the new version.
- **Adaptive Filtering (Beta)**: pick a filter once and the app keeps it fitted to your level and class. See [Adaptive Filtering](Adaptive-Filtering).

Before anything is written, the app lists exactly which files go in your game folder and the name to choose in the game under **Options › Game › Item Filter**. Click a name to copy it.

<div align="center">
<img src="https://raw.githubusercontent.com/mohamedmoheyeldin/poe2filters.com/main/cloud/public/img/app/app-updates.webp" alt="The app's Settings page with the update schedule" width="720">
</div>

## Settings

| Setting | What it does |
|---|---|
| **Game filter folder** | Found automatically. Use **Choose…** if you keep the game somewhere unusual. |
| **When you close the window** | *Keep running in the background* (recommended) leaves a small icon next to the clock, or in the menu bar on a Mac, so filters keep updating. Turn it off and closing the window quits the app completely. |
| **When your computer starts** | *Start when my computer starts* is on by default: after a restart the app comes back by itself, quietly in the background. Turn it off if you'd rather open it yourself. |
| **Updates** | Only when you click, at login, every 3 hours, daily or weekly. |
| **Notify me** | A system notification when a background update changed your filters. |
| **Keep my edits** | Never overwrite or remove a filter file you changed by hand in the game folder. |

## How updating works

- On your schedule, the app asks poe2filters.com for the newest version of each filter you added (one tiny request each) and downloads only what changed.
- A filter you deleted by mistake comes back.
- With **Keep my edits** on, a file you edited yourself is left alone and listed as kept.
- The app only ever removes files it installed itself. Your own filters are never touched.
- If an update lands while the game is open, press the reload button next to the filter list in the game's options to load it.

In the background the app has no window open. It sleeps, and wakes every 15 minutes only to see if an update is due.

## The app updates itself

The app looks for a new version when it opens and once a day, and offers **Update & restart**. Every update is signed, and the app checks the signature before it installs anything. Your settings and your filters stay exactly as they are.

The Linux `.deb` is the one exception: it tells you a new version is ready, and you download it yourself.

## Where the filters go

| System | Folder |
|---|---|
| Windows | `Documents\My Games\Path of Exile 2` (a OneDrive-redirected Documents folder works too) |
| Linux with Steam (Proton) | `<Steam library>/steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games/Path of Exile 2` |
| Linux (native) and macOS | `~/Documents/My Games/Path of Exile 2`, on macOS also `~/Library/Application Support/Path of Exile 2` |

The folder button in the game's **Options › Game › Item Filter** opens the folder the game really uses.

## Remove everything

**Remove everything…** at the bottom of the app deletes the filters it installed, stops automatic updates and clears the app's settings. Filters you made or copied in yourself stay.

## More

The full technical description is in [docs/DESKTOP-APP.md](https://github.com/mohamedmoheyeldin/poe2filters.com/blob/dev/docs/DESKTOP-APP.md).
