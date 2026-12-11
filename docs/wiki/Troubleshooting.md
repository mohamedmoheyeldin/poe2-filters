Find your problem below. If nothing here fixes it, [report it](https://poe2filters.com/report) and I'll take a look.

## The filter doesn't show up in the game

1. Check the file ends in `.filter` and not `.filter.txt`. In Windows Explorer, turn on **View › Show › File name extensions** to see the real ending.
2. Check it is directly in the `Path of Exile 2` folder and not in a subfolder.
3. Press the reload button next to the filter list in **Options › Game › Item Filter**.
4. Make sure it's the folder the game really uses: the folder button on that same options screen opens it.

## I changed or updated the filter but the game looks the same

The game doesn't watch the file. Open **Options › Game › Item Filter** and press the reload button, or type `/itemfilter` and the filter's name in chat. The game also loads the newest version at your next login.

## The app can't find my game folder

Start the game once so it creates the folder, then open the app again. If it's still not found, use **Choose…** in Settings and pick the folder that the game's folder button opens. Folder locations for every system are in [Using the Desktop App](Using-the-Desktop-App#where-the-filters-go).

## Windows blocks the installer

Click **More info**, then **Run anyway**. Why this happens: [Install the Desktop App](Install-the-Desktop-App#why-windows-shows-that-warning).

## macOS says the app can't be opened

Open **System Settings › Privacy & Security** and click **Open Anyway**.

## The Linux AppImage does nothing

Make it executable first with `chmod +x`, and check that WebKitGTK 4.1 is installed (most desktops have it).

## I'm missing drops I want to see

- Hold **Alt** (L3 on a controller) to check what is hidden on the ground.
- Drop one strictness level. See [Choosing a Filter](Choosing-a-Filter#2-pick-a-strictness).
- With Adaptive Filtering, open **Why Hidden** in the app. It lists everything that is dimmed or hidden and why, with one click to show it again.

## A custom sound doesn't play

- Extra sound packs work on PC only.
- Installed by the app: the `.mp3` files live in `poe2filters-sounds` inside your filter folder. Don't move, rename or empty that folder. If you did, install the filter again from the app.
- Downloaded from the website: unzip everything so the `.mp3` files sit next to the `.filter` file.
- Reload the filter in the game after fixing the files.

## Adaptive Filtering

**It says "Character not detected yet".**
A new character is unknown until its first level-up. Level up once and the app picks up the class and level. Until then the filter stays relaxed.

**I don't see the corner alert over the game.**
Play in **Borderless (Windowed Fullscreen)**. In exclusive Fullscreen only the sound and the notification can reach you.

**The filter didn't change after the alert.**
The alert means the file changed. The game loads it when you press Reload under **Options › Game › Item Filter**.

**I switched characters and the look is wrong.**
If you gave characters their own filters, each one has its own Auto file. The app tells you which file belongs to the character you are playing. Choose that one in the game.

**It's on PlayStation or Xbox?**
No. Adaptive Filtering needs the game's local log, which consoles don't have. See [Console Players](Console-Players).

## The app didn't update my filter

- Check the schedule in **Settings › Updates**. *Only when I click* runs nothing in the background.
- With **Keep running in the background** off, the app does nothing while it's closed.
- With **Keep my edits** on, a file you changed by hand is left alone on purpose.

## The app isn't running after I restart my computer

Check that **Keep running in the background** and **Start when my computer starts** are both on in Settings. The app puts its start entry back every time it opens, so opening it once repairs a missing entry.

## Still stuck?

[Report a bug](https://poe2filters.com/report) with your system, the app's release name (shown under **About & updates**) and what you expected to happen. The app's **Report a problem** link fills most of that in for you.
