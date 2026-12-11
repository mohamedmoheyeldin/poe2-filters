# Install the Desktop App

**PoE2 Filter** is a small free app for Windows, macOS and Linux. It installs any filter from poe2filters.com into your game folder and keeps it up to date in the background.

<div align="center">
<img src="https://raw.githubusercontent.com/mohamedmoheyeldin/poe2-filters/main/cloud/public/img/app/app-site.webp" alt="The desktop app's filter list" width="720">
</div>

## Download

Get the newest version from [poe2filters.com/desktop](https://poe2filters.com/desktop) or from the [latest release](https://github.com/mohamedmoheyeldin/poe2-filters/releases/latest) on GitHub.

| System | File to download |
|---|---|
| Windows 10 and 11 (64-bit) | `PoE2-Filter_…_x64-setup.exe` |
| macOS (Apple Silicon and Intel) | `PoE2-Filter_…_universal.dmg` |
| Linux | `PoE2-Filter_…_amd64.AppImage` or `.deb` |

## Windows

1. Download the `.exe` installer and run it.
2. Windows will probably show a blue box that says **"Windows protected your PC"**. Click **More info**, then **Run anyway**.
3. Finish the installer and open PoE2 Filter. It finds your Path of Exile 2 folder by itself.

### Why Windows shows that warning

The Windows installer is **not code signed yet**. SmartScreen shows that box for any app it doesn't recognize, and an unsigned app from a small project is exactly that. It doesn't mean something was found in the file.

What you can check for yourself:

- The whole source code is public in [this repository](https://github.com/mohamedmoheyeldin/poe2-filters).
- Every release is built by GitHub from that public source, not on a private computer.
- Only download the installer from poe2filters.com or the GitHub releases page linked above.

After the first install you don't download it again. The app updates itself, and it only installs an update whose signature matches the key built into the app.

## macOS

1. Download the `.dmg`, open it and drag **PoE2 Filter** into Applications. One app covers Apple Silicon and Intel Macs.
2. Open it. If macOS blocks it the first time, open **System Settings**, then **Privacy & Security**, and click **Open Anyway**.

## Linux and Steam Deck

**AppImage** (works on every distribution, and updates itself):

```sh
chmod +x PoE2-Filter_*_amd64.AppImage
./PoE2-Filter_*_amd64.AppImage
```

**.deb** (Debian, Ubuntu and relatives):

```sh
sudo apt install ./PoE2-Filter_*_amd64.deb
```

The `.deb` tells you when a new version is ready to download; the AppImage installs updates by itself.

The app needs WebKitGTK 4.1, which most desktops already have. On Steam Deck, switch to **Desktop Mode** first. The app finds the game's folder inside Steam's Proton prefix, in every Steam library, including Flatpak and Snap Steam.

## First run

1. **Open the app.** It looks for the game's filter folder. If it can't find it, start the game once or use **Choose…**.
2. **Pick your filters.** Any filter from the site, or your own from an editor share link. Or turn on [Adaptive Filtering](Adaptive-Filtering).
3. **Choose when to update.** Daily is a good default.
4. **Select it in the game.** Options, then Game, then Item Filter. The app shows the exact name to pick; click it to copy.

More detail on every setting: [Using the Desktop App](Using-the-Desktop-App).

## Uninstall

Press **Remove everything…** at the bottom of the app first. It deletes the filters the app installed, stops background updates and clears its settings. Then uninstall the app the usual way for your system.
