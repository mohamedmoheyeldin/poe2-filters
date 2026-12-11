# Install a Filter by Hand

You don't need the desktop app to use a filter. Download the `.filter` file from [poe2filters.com/filters](https://poe2filters.com/filters) or the [editor](https://poe2filters.com/editor), put it in the game's filter folder, and pick it in the game.

> In Chrome or Edge, **Save to game folder** on a filter page or in the editor does the copy in one click.

## Windows

1. Download the **.filter** file.
2. Move it to `Documents\My Games\Path of Exile 2`.
3. In the game open **Options › Game › Item Filter**, choose the filter and press the reload button.

## Mac

1. Download the **.filter** file. It lands in your Downloads folder.
2. Find the game's filter folder. It's usually `~/Documents/My Games/Path of Exile 2` or `~/Library/Application Support/Path of Exile 2`. In Finder press **Cmd+Shift+G** and paste one of them.
3. Drag the file into that folder, then pick it in the game under **Options › Game › Item Filter**.

Playing through CrossOver or another Windows layer? The folder is inside the bottle, under `drive_c/users/<you>/Documents/My Games/Path of Exile 2`.

Playing through GeForce Now? There is no local game folder, so use the [console way](Console-Players).

## Linux and Steam Deck

1. Download the **.filter** file. On Steam Deck, switch to **Desktop Mode** first.
2. With Steam, the game's folder is:

   ```
   ~/.local/share/Steam/steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games/Path of Exile 2
   ```

3. Pick it in the game under **Options › Game › Item Filter**.

Game in another Steam library? Start from that library's `steamapps` folder instead. Flatpak Steam keeps it under `~/.var/app/com.valvesoftware.Steam/.local/share/Steam`.

## Can't find the folder?

Two ways that always work:

- In the game, open **Options › Game › Item Filter** and press the folder button. It opens the folder the game really uses.
- On Mac or Linux, run this in a terminal. The filter goes in the folder it prints:

  ```sh
  find ~ -name poe2_production_Config.ini 2>/dev/null
  ```

## Filters with extra sound packs

If you chose an extra sound pack on the website, the download is a zip with the filter and its `.mp3` files. Unzip everything into the filter folder so the sounds sit next to the filter. Filters that use the game's built-in sounds are a single file. More in [Sounds](Sounds).

## Keeping it current

A filter you installed by hand doesn't update by itself. Download it again after an update, or let the [desktop app](Install-the-Desktop-App) keep it current.
