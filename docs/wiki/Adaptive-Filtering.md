# Adaptive Filtering

> **Beta · For PC players, in the desktop app.** Off until you turn it on.

Most filter sites give you a file and leave the switching to you. With Adaptive Filtering you pick any filter once, and the free desktop app keeps it fitted to how far you are and what you play: looser while you level, tighter in the endgame, with gear for other builds dimmed. You click Reload in the game when it tells you, and that's all.

<div align="center">
<img src="https://raw.githubusercontent.com/mohamedmoheyeldin/poe2-filters/main/cloud/public/img/app/app-top.webp" alt="Adaptive Filtering in the desktop app" width="720">
</div>

The website's version of this page, with live examples: [poe2filters.com/adaptive](https://poe2filters.com/adaptive).

## Set it up

1. **Install the app.** See [Install the Desktop App](Install-the-Desktop-App).
2. **Pick a filter.** At the top of the app's Filters page, turn on **Adaptive Filtering** and press **Use** on any filter. One slider, **Adaptive Intensity**, sets how far it goes.
3. **Select it once in the game.** Options → Game → Item Filter → your filter's name with **Auto**, for example **Frostbound Auto**.
4. **Play.** As your level, area and class change, the app updates that same file. The **Reload Alert** tells you when: Options → Game → Item Filter → Reload.

Nothing is written to your game folder until you confirm how it works.

## The seven parts

| Part | What it does |
|---|---|
| **Level Awareness** | Adjusts strictness to the area you are in and to your character's level. Looser early, tighter late, and it doesn't flip back and forth. |
| **Class Awareness** | Sees your class, then your ascendancy, and dims or hides gear that doesn't fit the build you are likely playing. Dim first, hide only at higher settings. |
| **Adaptive Intensity** | One slider for how far both go. *Auto* keeps them in step; *Custom* gives you a slider for each, and lets you pin one strictness. |
| **Your look** | The look, sounds, beams and base settings you picked are always the base. Adaptive Filtering only adds its layer on top. |
| **Always Show Valuables** | On by default. Currency, uniques, valuable bases and gems, and anything worth trading stay visible at every setting. |
| **Why Hidden** | A list of everything it dims or hides and the reason, with one click to show it again. |
| **Reload Alert** | Tells you when the file changed: a small corner alert, a sound, a tray dot and a notification. |

It works with every poe2filters.com look and with your own filters from the editor. Colors, sounds and beams stay exactly as you chose them.

## A filter for each character

By default every character shares the main filter you chose, and the app refits that one file to whoever you are playing.

If you want different looks for different characters:

1. In the app, open **Characters**.
2. Give any character its own filter in the **Filter** column.
3. Each look in use gets its own file in the game folder, for example **Frostbound Auto** beside **Emberforge Auto**. The app keeps all of them up to date.
4. When you switch characters, the app tells you which file is theirs. Choose it once in the game under **Options → Game → Item Filter**.

The app never picks the file for you, because it sends nothing to the game.

A brand-new character is unknown until its first level-up. Until then the app shows "Character not detected yet" and stays relaxed, so nothing useful is hidden.

## Label text size

Adaptive Filtering has a **Text size** choice for item labels. *Standard* is the filter's own size; *Small*, *Large* and *Extra large* make every name tag smaller or bigger, within what the game allows.

## What is never hidden

- Currency, uniques, jewels, rings, amulets, belts, flasks, charms, runes, soul cores, uncut gems, waystones, tablets and quest items.
- Rare gear, and any piece that is corrupted, mirrored, enchanted or of high quality: it keeps your look's own rule.
- Anything the app doesn't know yet. New items from a patch always show until the data is updated.

## The Reload Alert

- A small alert in a corner of the screen you choose. It only shows text: it never takes focus, and clicks pass through it.
- A short sound, a dot on the tray icon until you've reloaded, and a system notification. Each one has its own switch.
- Changes are batched, so a quick run through three areas gives you one alert, not three. You can also hold changes until your next town or hideout.
- Play in **Borderless (Windowed Fullscreen)** to see the corner alert over the game. In exclusive Fullscreen only the sound and the notification can reach you.

### Why can't the app reload for me?

The game reads a filter file when you select it, when you press Reload and when you log in. It doesn't watch the file. The only way for an app to reload it would be to press keys or click in the game, and sending input to the game is exactly what Grinding Gear Games doesn't allow. So that one click stays with you.

## What it reads, and what it doesn't

- Path of Exile 2 writes a plain text log while you play: `Client.txt`, in the game's `logs` folder. The game writes it by itself; nothing is added to the game to get it.
- The app reads two kinds of lines: the level of each area you enter, and your character's class and level when you level up. Towns and hideouts are ignored.
- It doesn't read the game's memory, your screen, your stash or your chat.
- No account and no sign-in are involved. What it learns about your characters stays on your PC and is never uploaded.
- It never presses keys, clicks or types anything in the game, and never changes game files. It writes only its own filter file, like any filter download.

More in [Privacy and Safety](Privacy-and-Safety).

## Questions

**Is this allowed by Grinding Gear Games?**
It is built to stay strictly inside their published rules for third-party tools: it reads a log file the game writes, writes a filter file like any download, and never sends input to the game or automates anything in it. Grinding Gear Games doesn't certify third-party tools, so nobody can promise more than that.

**Will I miss loot?**
Always Show Valuables is on by default and keeps currency, uniques, rares and anything worth trading visible at every setting. Class Awareness dims before it hides, and Why Hidden lists everything it touches, with one click to show it again.

**Any class can use any weapon. Does it hide mine?**
Weapons are handled gently for that reason: at most settings, weapons your class rarely uses are only dimmed, and rare and unique ones are never touched. If you play an unusual build, set the class yourself or turn Class Awareness off in Custom.

**Is it fully automatic?**
Almost. Detecting, deciding and writing the file are automatic. Loading it in the game is one click from you.

**Can I turn it off?**
Yes. Turning it off stops reading the log and removes the file it wrote. Your other filters are never touched.

**What about consoles?**
Adaptive Filtering is not available on PlayStation or Xbox. See [Console Players](Console-Players).

## It's a Beta

I've tested it in every way I can, and I'm doing my best to keep the website and every filter updated. If anything doesn't work as expected, please [report it](https://poe2filters.com/report). Suggestions, enhancements and changes are very welcome.
