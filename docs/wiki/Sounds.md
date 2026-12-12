A filter can play a sound when something worth picking up drops. There are two kinds of sound. On the website they are two lists; in the desktop app's Adaptive Filtering settings they are one **Sounds** list with two groups: "Built into the game" first, then "Custom sound packs (.mp3 files, PC only)". Picking one replaces the other.

## Game sounds (the default)

Every poe2filters.com filter plays the **game's built-in alert sounds** by default.

- Nothing extra goes in your game folder: the filter is a single file.
- It sounds the same on PC, PlayStation and Xbox.
- It works the moment you select the filter.

## Extra sound packs (optional, PC only)

Extra sound packs are original `.mp3` sounds made for poe2filters.com. They are a choice, never the default. On the website you can press ▶ to hear the real files before you pick one.

They only work on a PC, because the game has to read the `.mp3` files from your filter folder.

### The `poe2filters-sounds` folder

When the **desktop app** installs a filter with an extra sound pack, it keeps the `.mp3` files in one folder named **`poe2filters-sounds`** inside your filter folder:

```
Documents\My Games\Path of Exile 2\
├── Emberforge Torch.filter
├── Frostbound Auto.filter
└── poe2filters-sounds\
    ├── ….mp3
    └── ….mp3
```

That way the game's filter list and your folder show only your filters. A few things to know:

- **Don't move or rename the folder.** The filter points at the sounds by that path.
- Loose sound files from older app versions are moved into the folder automatically.
- When no installed filter uses a sound any more, the app removes it, and removes the folder once it's empty.
- Sound choices are in the [Adaptive Filtering](Adaptive-Filtering) settings in the app.

### Downloading from the website instead

A filter with an extra sound pack downloads as a zip from the website. Unzip **everything** into the filter folder, so the `.mp3` files sit right next to the `.filter` file.

## Console players

A PlayStation or Xbox gets its filter from your pathofexile.com account, which stores the filter's text and nothing else. There is nowhere to put sound files, so the console export always uses the game's built-in sounds. More in [Console Players](Console-Players).

## Changing or silencing sounds

Open the filter in [the editor](The-Filter-Editor) and change any sound in one click. A good habit is to keep loud sounds for the drops that matter and turn the rest down, so you notice the important ones.

## Sound isn't playing?

See [Troubleshooting](Troubleshooting#a-custom-sound-doesnt-play).
