# Changelog

What changed for players, newest first. The website's [/changelog](https://poe2filters.com/changelog) page, its feed, the app's "What's new" and [/desktop/whats-new](https://poe2filters.com/desktop/whats-new) are all built from this file.

<!--
How this file is written (scripts/changelog.mjs reads it; `node scripts/changelog.mjs check` verifies it):
- Every pull request adds its entries under "## Unreleased", in the right group:
  ### Added, ### Changed, ### Fixed, ### Removed, ### Security, ### Filters & data packs
- Every entry starts with one or more tags: [App] [Website] [Filters] [Data]
- Say what changed for players, in plain words. No thresholds, tables or internals.
- A release is "## <release name> - YYYY-MM-DD", then a "build" comment when it ships an app build,
  then one summary line. `node scripts/release.mjs` writes that from Unreleased.
- "Note: ..." after the entries is shown under the release.
-->

## Unreleased

### Changed

- [Filters] Repeated drops are easier to read in every filter: when several of the same currency, rune or fragment drop together as one stack, that single label now stands out one step more than a single piece, so a pile is easy to spot and grab. (The game draws one label per drop, so separate drops can't be merged by any filter.)
- [Filters] [Website] Currency tiers no longer follow trade prices. Every filter uses its own fixed tiers until Grinding Gear Games' own exchange data can be used.

### Fixed

- [Website] Importing a filter keeps the changes you made to a tier's look again, instead of taking the look of its louder stack rule.

### Removed

- [Website] The editor no longer links items to outside wiki and database sites; every item still links to its tier list and its place in the filter.

## Beta V16 - 2026-12-17

Filters load in the game again after PoE2 refused them over one item name.

### Fixed

- [Filters] Filters load in the game again: PoE2 refused every filter with "No base types found exactly matching Crimson Copper". Crimson Copper, Crimson Silver and Crimson Leather are no longer named by the filters; they still show, with an alert, as new items.

## Beta V15 - 2026-12-12
<!-- build: 0.16.0 -->

The app follows your characters by itself, in the background, and no longer shows or names any of them.

### Changed

- [App] Adaptive Filtering no longer lists your characters or asks you to pick one. It follows whoever you play by itself, in the background, from the game's log: after logging in, your character is recognized at its next level-up. The status line shows class, level, stage and strictness, never a character's name. Any per-character settings made before are cleared, so every character uses the main settings.

## Beta V14 - 2026-12-12
<!-- build: 0.15.0 -->

The app finds your new 1.0 characters again and never guesses who you play, with one simpler Sounds list.

### Changed

- [Website] The Path of Exile 2 1.0 note on the home page now says every filter supports 1.0 and the new Duelist and Shadow classes, with a link to report any problem.
- [App] Adaptive Filtering has one Sounds list instead of two. The game's built-in sounds come first (they work on PC and console), and the custom .mp3 sound packs (PC only) are in their own group at the bottom of the same list.
- [App] While Adaptive Filtering is on, the filter it uses is shown first in the filter list, under "In use now", and the button at the bottom names any other filter it updates.

### Fixed

- [App] Adaptive Filtering notices new characters again. Since PoE2 1.0, a character made after another one could be taken for a party member, so "Follow a character" didn't list it and the filter kept the old character's class. Every character the game log mentions can now be picked there, and the app no longer guesses who plays after you log in: it waits for a level-up, or for you to pick or follow a character. The status line under the filter now reads in plain words: your character, class, level, stage of the game and strictness, or "No character yet".
- [Website] [App] Duelist and Shadow filters can be picked and downloaded on the site and in the app. Since 1.0 came out they were refused as an unknown class.
- [Filters] Class filters now show your class's rare weapons and armor in the colors of the look you picked. Before, those labels kept the game's plain gray text on black in every look.
- [Filters] Rising Tide: labels that grow for bigger stacks and the campaign now also get their beam and alert sound.

## Beta V13 - 2026-12-12

Every filter works in Path of Exile 2 1.0, with the new swords, daggers, traps and shield types.

### Fixed

- [Filters] [App] Every filter loads in Path of Exile 2 1.0 again. The game refuses a whole filter that names one item it no longer has, and 1.0 removed or renamed some items (such as Vision runes and some omens). Those names are gone from every filter, editor rules you saved with the old "Shields" type now use the three new shield types, and an automatic check stops any filter with a name the game doesn't know from going out.

### Filters & data packs

- [Filters] Ready for Path of Exile 2 1.0: filters now know the new item classes (one- and two-handed swords, daggers and traps, and the three kinds of shields: tower shields, crest shields and targes), so the Duelist's and Shadow's gear is sorted and highlighted like every other weapon. Every filter updates by itself.
- [Data] Adaptive Filtering knows the 1.0 item classes too: the Duelist's swords and the Shadow's daggers and traps count as their weapons, and the three new kinds of shields are treated like other armor.
- [Filters] New: the 1.0 league's castle treasury materials (irons, golds, hides, bloodvials, Raw Bloodstone, Mark of Silas) get their own tiers, and pinnacle keys and Expedition logbooks always show.

## Beta V12 - 2026-12-11
<!-- build: 0.14.0 -->

Calmer update checks in the app, a tidier Adaptive Filtering screen, and safer loading of your saved filters in the editor.

### Changed

- [App] Adaptive Filtering no longer shows an "Assuming you're on…" line in its settings. If the app ever follows the wrong character, press "This is my character" in the Characters list, or just level up once.

### Fixed

- [Website] The editor checks the filters it keeps in your browser when loading them, and skips any entry that is broken or wasn't made by the editor.
- [App] Checking for updates no longer fails for a while right after a new version comes out: a new version only appears once the files for every system are ready.
- [App] "Check for updates" says you have the newest version whenever nothing newer is ready for your system, and only shows an error, in plain words, when it really couldn't check (for example with no internet). It no longer shows "Up to date" next to an error.

## Beta V11 - 2026-12-11
<!-- build: 0.13.0 -->

Install any filter straight from the site into the desktop app with one click, plus faster pages and a smoother editor.

### Added

- [Website] [App] Install with the app: a new button on every filter's page, in each filter's options on the Filters page and in the editor's bottom bar opens the desktop app with that filter. The app shows the filter's name, asks before it installs anything, then puts it in your game folder and keeps it up to date. Links set up for Adaptive Filtering open straight into its setup. Only shown on Windows, Mac and Linux computers. Needs the newest app; without it, the button points to the download.

### Changed

- [Website] Faster, lighter pages: each page asks for its own code right away instead of after the main script, the site icons and logos are about three times smaller, the Adaptive Filtering page and the printable filter card use small WebP logos, and phones get a smaller home page picture.
- [Website] The editor opens faster and no longer jumps while it loads: the tabs and your filter card are there from the start, and the loot preview loads after the editor is ready.

### Fixed

- [Website] The editor's loot preview no longer keeps resizing itself on Windows, where the browser draws scroll bars.

## Beta V10 - 2026-12-11
<!-- build: 0.12.0 -->

Small reliability fixes in the app, a place on GitHub to ask questions and share filters, and clearer words about the Windows installer.

### Added

- [Website] There's now a place to ask questions, suggest ideas and show off your own filters: [Discussions on GitHub](https://github.com/mohamedmoheyeldin/poe2filters.com/discussions), linked from the About page.

### Changed

- [Website] On a very busy day, when parts of poe2filters.com have to pause, a short note at the top of the page says so. Filter downloads, filter pages and the desktop app keep working.
- [App] When poe2filters.com is very busy, the app says so plainly, keeps your filters as they are and tries again on its next check.
- [Website] The Desktop app page and the code signing policy now say plainly that the Windows installer isn't code signed yet, and how to get past the Windows warning.

### Fixed

- [App] Turning Keep running in the background on or off, and Remove everything, no longer make the window wait while files are written.
- [App] The Adaptive Filtering list of items to show again keeps a steady order, whatever language your computer uses.

## Beta V9 - 2026-12-11
<!-- build: 0.11.0 -->

The app starts with your computer, so it is back after every restart.

### Added

- [App] Start when my computer starts: a new switch in Settings, on by default. After a restart or shutdown the app comes back by itself, quietly in the background with its icon next to the clock (in the menu bar on a Mac). Works on Windows, Mac and Linux.

### Fixed

- [App] The app could stay closed after a computer restart even with Keep running in the background on. It now checks its start entry every time it opens and puts it back if it is missing, and installing a newer version over an old one no longer removes it.

## Beta V8 - 2026-12-10
<!-- build: 0.10.0 -->

A filter for every character with all of them kept up to date, a tidy folder for sound files, and a text size choice for item labels.

### Added

- [App] Adaptive Filtering: every character can have its own filter. Choose it under Characters; each one gets its own Auto file in the game folder, the app keeps all of them up to date, and when you switch characters it tells you which file to choose in the game.
- [App] Extra sound packs: the app now keeps their .mp3 files in one folder named poe2filters-sounds inside your filter folder, so only your filters show there. Loose sound files from older versions are moved in automatically.
- [App] Adaptive Filtering: a Text size choice for item labels. Standard is the filter's own size; Small, Large and Extra large make every name tag smaller or bigger. The website's filter pages already offer the same choice.
- [Website] The Adaptive Filtering page answers how several characters and several Auto filters work, in every language.

## Beta V7 - 2026-12-10
<!-- build: 0.9.0 -->

A simpler Filters page in the app with one button that always says what it does, the game's built-in sounds by default with extra sound packs as a choice, and clearer words for console players.

### Changed

- [Filters] [Website] [App] Every filter now plays the game's built-in sounds by default, so nothing extra goes in your game folder and a filter sounds the same on PC, PlayStation and Xbox. Sounds are two separate lists: Game sounds (built in, work everywhere) and Extra sound packs (poe2filters.com's own .mp3 files, a choice for PC). In the app both are in the Adaptive Filtering settings.
- [Website] Console: the export for PlayStation and Xbox always uses the game's built-in sounds, and the console guide, the install guide and its questions explain why custom sounds can't work on a console.
- [App] The end of the Filters page is short: one row of links to the website in place of the long text, and the Install box goes away when Adaptive Filtering has nothing to install.
- [Website] Clearer for console players: Adaptive Filtering is not available on PlayStation or Xbox, and changing strictness there is done by hand. The Adaptive Filtering page, the console guide and the questions say so in every language, with what I'm doing about it.
- [Website] Choosing a strictness is simpler: the guide suggests one from where you are in the game and shows the seven by name. The question about how much your items are worth is gone, and the advice no longer talks about Divine Orbs.
- [Website] The globe next to the language list is gold, like the rest of the site.
- [App] The Filters page reads top to bottom: turn Adaptive Filtering on, set it up, choose the filter. One button stays at the bottom of the window and always says what it will do, such as "Apply and turn on" or "Apply changes", so there is no scrolling back up. The window opens larger, the filter list shows two across and no longer scrolls inside the page.
- [App] Downloads are simpler: one installer for Windows (.exe), one for Mac (.dmg), and an AppImage or a .deb for Linux. The .rpm package is gone; the AppImage works on Fedora and every other Linux.
- [Website] Pages load faster, mostly on phones and on a second visit: fonts, pictures and page files are kept by the browser for longer, and pictures come in the size the screen needs.

### Fixed

- [Website] Screen readers and keyboards: the phone menu button says what it is and whether it is open, the editor's live preview can be scrolled with the keyboard, and dimmed text on the Adaptive Filtering page is easier to read.
- [Website] Filter pages and the Desktop page no longer jump while they load.

## Beta V6.1 - 2026-12-10
<!-- build: 0.8.1 -->

Fixes for Beta V6 on Windows: Test alert works and says what each layer did, leftover sound files are removed, and buttons that are switched off no longer look like the app is stuck.

### Fixed

- [App] Reload Alert: "Test alert" did nothing on Windows. It now shows the corner alert, plays the sound and puts the dot on the tray icon.
- [App] Adaptive Filtering: the red "Choose a filter first" line now goes away once you press Use on a filter.
- [App] Adaptive Filtering: the first-time popup now says that it waits for your answer to "are you new?", and after "Remove everything" the Adaptive settings start clean without reopening the app.
- [App] Adaptive Filtering: if its filter file is deleted from the game folder while it is on, the app writes it again within a few seconds.
- [App] While Adaptive Filtering is on and no other filter is picked, the Install Filters button is replaced by a line saying Adaptive Filtering writes its file itself.
- [App] Turning Adaptive Filtering off, or "Remove everything", can no longer be followed by a filter write that was already on its way.
- [App] The Reload Alert said "Reload" twice. It now reads "In game: Options → Game → Item Filter → Reload".
- [App] A button that can't be used yet, such as Install Filters with nothing picked, no longer shows the loading cursor as if the app were stuck. It now looks switched off and says what to do first.
- [App] "Remove everything" and turning Adaptive Filtering off now also remove the poe2filters.com sound files, and changing filters removes the sounds of the old one. A sound that another filter in the folder still uses, and your own sound files, always stay.

### Changed

- [App] Reload Alert: after "Test alert" the app says what each layer did and what is blocked, such as Windows notifications being switched off.

## Beta V6 - 2026-12-10
<!-- build: 0.8.0 -->

Adaptive Filtering (Beta) replaces LootSync: one filter that adapts to your level and your class as you play. For PC players, in the desktop app.

### Added

- [App] Adaptive Filtering (Beta): pick a filter once and the app keeps it fitted to how far you are and what you play. It replaces LootSync and Match my character.
- [App] Level Awareness: strictness follows the area you are in and your character's level through the whole campaign and endgame, in finer steps than before, without flipping back and forth.
- [App] Class Awareness: the app sees your class, then your ascendancy, and dims or hides gear that doesn't fit the build you are likely playing. It dims before it hides.
- [App] Adaptive Intensity: one slider from Gather Everything to Maximum. Custom gives you separate sliders for Level Awareness and Class Awareness, a class of your choice and a pinned strictness.
- [App] Always Show Valuables: on by default. Currency, uniques, rares, jewelry, gems and anything worth trading stay visible at every setting.
- [App] Why Hidden: a list of everything Adaptive Filtering dims or hides and why, with one click to show it again, a "Would this show?" lookup and a change history.
- [App] Reload Alert: a small corner alert over the game, a sound, a tray dot and a notification tell you when to press Reload. Each layer has its own switch, and there is a Test alert button.
- [App] "How Adaptive Filtering works": shown before anything is written. Nothing changes in your filter folder until you confirm it, and later changes are previewed before you apply them.
- [App] Each character has its own state on your PC. Switching characters brings the right filter back, and when the app isn't sure who is playing it stays relaxed and lets you pick.
- [App] "Report a problem" prepares the details for you to read and paste. Nothing is sent by the app.
- [App] "What's new" shows once after each update.
- [App] The game's log is also found in Proton, Wine, Lutris, Heroic, Flatpak and Snap installs.
- [Website] A new page, How Adaptive Filtering works, with examples, what is never hidden and what the app reads. In six languages.
- [Website] Report a bug and Feedback & suggestions, at /report. No account needed.
- [Website] This changelog as a page at /changelog, with a feed at /changelog.xml and a "Latest update" link on the home page.
- [Website] A console section: what works on PlayStation and Xbox today, and the static versions of every filter.
- [Data] Adaptive data: what the app knows about classes, ascendancies and the game's stages now updates by itself after a game patch, signed and checked like app updates.

### Changed

- [App] If you used LootSync, your filter and choices are carried over. Look them over and press Apply once; until then your filter file stays exactly as it is.
- [App] The "Only tell me" mode is gone. Adaptive Filtering always keeps one file, and the Reload Alert tells you when it changed.
- [Website] LootSync is now Adaptive Filtering everywhere. Old links to /lootsync and /auto-strictness lead to the new page.
- [Website] [App] New licenses from this release on: the code is Apache 2.0, the filters are CC BY 4.0 (credit "poe2filters.com by Mohamed Moheyeldin"), and the Adaptive Filtering engine and its data are all rights reserved. Versions already released under MIT stay MIT.
- [Filters] The notice inside every poe2filters.com filter file now says CC BY 4.0 instead of MIT.
- [Website] [App] [Filters] The seven strictness levels are now I Bonfire, II Brazier, III Lantern, IV Torch, V Candle, VI Ember and VII Spark. The less light, the less loot shows. They replace Soft, Regular, Semi-Strict, Strict, Very Strict, Uber Strict and Uber Plus Strict, in the same order. Links, saved filters and installed files keep working.
- [Website] poe2filters.com now offers one collection: the filters made by poe2filters.com, kept up to date, with new filters added over time. You can still customize any filter in the editor and pass it on with a share link.

### Fixed

- [Website] The editor's live preview works like the one on the home page and shows hidden items.

### Removed

- [Website] Publishing, publisher profiles, ratings, reports on filters and the Top lists page. Old links to them open the Filters page.
- [App] The "Publisher key" setting and the "Players" group in the Filters list.

## Beta V5 - 2026-12-10
<!-- build: 0.7.0 -->

Every filter in the app is now made by poe2filters.com or shared by players, and choosing a filter is smoother.

### Changed

- [App] The app installs only poe2filters.com filters, filters players share there, and your own from the editor.
- [App] Filters from the older source are no longer offered. Any the app installed earlier are removed from the game folder on the next update; with Keep my edits on, files you changed stay.
- [App] If LootSync was following one of those older filters, it now follows Emberforge until you choose another filter.
- [App] Choosing a filter for LootSync keeps the list where it is and confirms the choice right there, with no jump back to the top.
- [App] A new app installs nothing until you choose a filter.

## Beta V4 - 2026-12-10
<!-- build: 0.6.0 -->

LootSync is now at the top of the Filters page, with far fewer choices to make.

### Changed

- [App] LootSync moved from Settings to the top of the Filters page.
- [App] Three clear choices: Off, LootSync (Auto) and Manual. With LootSync (Auto) you only choose a filter; Manual opens every option.
- [App] Class and Strictness are two separate choices, and each one can be on LootSync (Auto) or fixed.
- [App] One place to choose a filter: while LootSync is on, the Filters list is the picker, with a Use button on every filter.
- [App] A cleaner view: no character names or area levels, just one line that says LootSync is on.

## Beta V3 - 2026-12-10
<!-- build: 0.5.0 -->

LootSync: the app keeps your filter at the strictness and class that fit your character.

### Changed

- [App] LootSync replaces Match my character. Your filter is one file named after its look, such as Frostbound Auto, and the app changes what it holds as your character goes from the campaign into maps.
- [App] Class and strictness are separate choices. Each one can follow the game (LootSync (Auto)) or stay where you put it: Any class, one class, one strictness, in any combination.
- [App] With Class on LootSync (Auto), the app reads your class from the game's log when your character levels up and switches to that class's filter.
- [App] Paste a LootSync link from poe2filters.com or the editor and the app sets everything up.
- [App] The reload message now also shows inside the app's window, and a button in Settings shows you what the notification looks like.
- [App] It still only reads the game's log, never sends anything to the game, and is off until you turn it on. One click on reload in game loads each change.

## Beta V2 - 2026-12-09
<!-- build: 0.4.0 -->

The app keeps your filters current from the tray, finds filters faster and can match your filter to your character.

### Changed

- [App] Closing the window keeps the app next to the clock (the menu bar on a Mac), so filters keep updating. Turn that off in Settings and closing quits it completely.
- [App] A clearer Install box: the exact filter names to pick in game, ready to copy.
- [App] Quick picks in the filter list (Campaign, Maps, Endgame and more) and a last-update tag on every filter.
- [App] Sound packs are copied next to the filter, so filters with their own sounds work right away.
- [App] Match my character: pick any filter and the app makes it stricter as you move from the campaign into maps, with your class on poe2filters.com looks. One click on reload in game loads it. It only reads the game's log, never sends anything to the game, and is off until you turn it on.
- [App] The app shows release names only, like Beta V2.

## Beta V1 - 2026-12-08
<!-- build: 0.3.0 -->

The app now looks like the website and installs any filter from poe2filters.com.

### Changed

- [App] A new look that matches the website.
- [App] Three clear pages: Filters, Settings, and About & updates.
- [App] Install any filter from poe2filters.com: the site's own filters, community filters, and share links from the editor.
- [App] Every filter you install is kept up to date for you.
- [App] The app updates itself in the background. No more downloading new versions by hand.

Note: Coming from the first version (0.1.0)? Download Beta V1 once by hand. After that, updates install by themselves.

## First version - 2026-12-06
<!-- build: 0.1.0 -->

The first public build.

### Changed

- [App] Finds your Path of Exile 2 filter folder and installs ready-made filters into it.
- [App] Pick a filter style and a strictness, and the app keeps that filter up to date.

## History before versioned releases

Notes from before releases had names, as they were written at the time.

### 2026-12-09: filters that use everything the game can do (local preview, not released yet)

- Every look now uses the whole filter toolbox: flares as an item lands, see-through labels for small drops, a reserved minimap mark for the very best, sounds that come from where the item dropped, and no item clink under an alert.
- Four exclusive looks: Starfall, Herald's Code, Rising Tide and Resonance.
- A sound library with ten original sound packs made by poe2filters.com, usable with any filter, and twelve alert packs with new names. Without the sound files, and on PlayStation and Xbox, the game's own alerts play instead.
- 300 main filters, one per look. The Filters page shows each look once; you choose its strictness, your class and its sounds on the card, see it on real loot, and download it.
- 210 new looks in seven groups: Elements and weather, Gems and metals, Seasons and skies, Wild places, Myth and legend, Art and craft, Ancient realms.
- Every poe2filters.com filter is now fully the site's own: its own rules and its own item tiers, built from the game's item list. Nothing of the base's is underneath, and these filters no longer mention him. the base filter stay listed, unchanged and credited to him.
- Every poe2filters.com filter file carries the site's own MIT license notice, which has to stay in the file.
- Items the filter doesn't know yet (new after a patch) always show, with a clear label.
- A new "Your armor" choice in the editor.
- Name your filter where you save it: the name, your name, version and description are in the editor's Save step, in Export and import, and behind Rename on the Active filter box.
- The filter's name follows your choices: pick another look, strictness or class and it renames itself ("Emberforge Candle (Monk)"), unless you typed your own name.
- The editor's Simple mode is three steps: pick a look, set strictness and class, save.
- Shorter Credits on the About page.
- Currency follows the market again: once a day, the site's own filters move currency, omens, essences, runes, soul cores and fragments up when they become valuable. A cheap day never hides an item the filter normally shows. Prices come from a third-party source for now; the plan is to switch to Grinding Gear Games' official Currency Exchange data once GGG approves the site's developer application.
- Filter cards show when the filter was last updated and what is in it.
- The preview shows only what the game can draw: the glow option is gone.

### 2026-12-07: desktop app 0.3.0 (not released yet)

- The app has the website's look: the same fonts, centered sections with a gold rule, gold-bordered boxes and the gilded Install button.
- It installs filters from poe2filters.com too: the site's own looks, filters players share there, and your own from the editor's share link. They update on the same schedule as the base's, and "Keep my edits" works for them too.
- The app updates itself: a new version installs when you open the app, or quietly in the background once a day. Every update is signed and checked before it installs.

### 2026-12-07: nothing from third-party price sites

- The site no longer uses any third-party price source. Trade prices are gone: every filter uses the base tiers, and the editor has no price section. Saved filters still open and work.
- Item pictures in hover cards and the editor now come from Grinding Gear Games' own public trade data. Currency, runes, essences, omens, fragments and other stackable items have pictures; uniques and bases use our own drawn icons.
- The trademark note moved from the About page to the footer.

### 2026-12-07: campaign checklist page removed

- The Campaign checklist page is gone from the site for now.

### 2026-12-07: credits in one place

- Look names and descriptions no longer name the color themes they're based on. Every outside source (the base filter, Grinding Gear Games, each color theme with its license, and the software we use) is now listed on the Credits page, and the footer mentions them. Filter files still carry the licenses they need.

### 2026-12-07: trade prices are optional

- Filters use the base tiers by default, and the site shows nothing about prices unless you ask for it: no prices on filter pages, publish, Find filters or the item preview.
- Path of Exile 2 filters can't read prices in the game. If you want them, turn on Trade prices (optional) in the editor's Advanced mode: we sort your currency tiers, and apply your hide/highlight lines, when the filter is built, and filters that use prices are rebuilt once a day.

### 2026-12-07: a guide for every platform, and prices where they're used

- The Guide's install steps now have a tab for each platform: Windows PC, Mac, Linux and Steam Deck, and PlayStation and Xbox, each with three numbered steps, the exact folder, and a Terminal command that finds it. The page opens on the tab for the device you're using.
- The strictness chooser is fully yours: every dropdown always works (the campaign now takes your wealth into account too), and a third dropdown lets you pick any of the seven strictness levels instead of the suggestion.
- The separate Prices page is gone: prices are there to sort your filter, not to read. Filter pages and the publish page now say which league's prices the filter's currency tiers use and when they were updated (or that it uses the base tiers).

### 2026-12-07: clearer look family names

- "App and editor themes" is now "Famous color themes", "Signature" is "Our signature looks" and "Game moods" is "Game genre moods", in the editor and on Find filters.

### 2026-12-07: more control over what the game really draws

- Every label color can now be see-through, not just the background: text and border opacity sliders in the editor.
- Sounds: "3D" plays an alert from where the item dropped (PlayAlertSoundPositional), and any rule can use your own sound file (a .mp3, .wav or .ogg next to the filter). The filter still loads if the file is missing.
- The game's own drop sound can be turned on or off per rule.
- The preview's label glow is now called "Glow (preview only)" and is off by default, because the game draws no glow. The preview shows what the game draws: text, border and background colors, size, beams, map icons and sounds.

### 2026-12-07: 85 looks, each built its own way

- 28 new looks: Cocoa, Atomic, Rosewood, Evergreen, Great Wave, Midnight Owl, Sweetfish, Ultraviolet, Cobalt Deep and Spark (open-source color themes are credited in the notices). A new "Game moods" family with our own palettes: Synthwave, Arcade Cabinet, Pocket Screen, Amber Terminal, Hellgate, Starship HUD, Sunken Treasure, Ink and Seal, Stained Glass, Brass Works, Vapor Dream, Glacier Keep, Glowshroom, Wasteland and Cyber Noir.
- Looks now differ in how they're built, not only in color: bold, full, top-only or no frames; washed, solid, glassy or plain labels; colored or neutral text; beams on the best only, as usual or on lots of drops; map icons by kind, by value or as simple dots; six label size profiles; and their own sounds. All 85 were checked: every pair differs, every label keeps its drop's color, and all text passes the 4.5:1 contrast check.

### 2026-12-07: ready for PoE2 1.0, and prices you can trust

- PoE2 1.0 (11 December): the Duelist (Knight, Master-at-Arms) and the Shadow (Assassin, Infiltrator) switch on by themselves on launch day, in every class picker, on Find filters and in the ready-made filters. A filter never names a weapon class the game doesn't know yet, so swords, daggers and traps are added once the base's 1.0 filter has them.
- Prices follow the new league (Conquerors of Wraeclast) by themselves, with its Hardcore version. Last league's prices are dropped the moment the league changes, and filters keep the base tiers until the new league has enough trade.
- More prices: uncut gems, lineage support gems, idols and every kind of unique.
- Safer prices: the price source is retried when it hiccups, broken or half-empty answers are refused, a wild jump on thin trade keeps the last good price, and rarely traded items say their price is rough. Prices older than a day and a half aren't used at all.
- Every place that shows prices now says how fresh they are ("updated 12 min ago"), and warns when the price source hasn't answered for a while.

### 2026-12-07: "Filter header"

- Filters built on the base's own look now say so at the top of the file: "Filter header". The header lists the ORIGINAL (the base filter and version, MIT) and who CUSTOMIZED it.
- Add your name as co-author when you publish (or in the editor's Settings) and it reads "customized by <your name> with poe2filters.com". The filter's page shows the same credit line.

### 2026-12-07: install guide, prices page, and proper links in search and chat

- New **Guide** page (`/guide`): install a filter on PC in three steps, a strictness chooser (where you are and how rich you are), good habits and the questions players ask most. Links to the console guide and the desktop app.
- New **Prices** page (`/prices`): today's prices for currency, runes, essences, omens, fragments and soul cores, in Divine and Exalted Orbs, grouped by the tier our filters give them, with change since yesterday, a 14-day trend line, and the items that changed tier today. `/api/prices/history` keeps one price per item per day for 14 days.
- Every page now has its own title, description and share card, so a filter link pasted into Discord or Reddit shows the filter's name, author and a picture. Filter and creator pages get their name in the browser tab before the page loads.
- New **Campaign checklist** (`/campaign`): every permanent campaign reward in Acts 1 to 4 and the Interludes (24 passive points, resistances, spirit, life, choices), ticked off in your browser. Acts 5 and 6 follow after 1.0.
- Filter pages have **Save to game folder** in Chrome and Edge: one click writes the file into `My Games\Path of Exile 2`, using the same remembered folder as the editor.
- `robots.txt` and `sitemap.xml` (every public page, filter and creator), and structured data for search engines (site search, FAQ, filters with ratings). While the beta gate is on, robots.txt still keeps search engines out.

### 2026-12-07: Divine Orb prices, Hardcore prices, and calmer color-blind looks

- Price rules can use Divine Orbs as well as Exalted Orbs, for example "highlight anything worth 2 div or more".
- Currency tiers per filter: this league's prices, Hardcore's prices, or the base tiers (best for Solo Self-Found, where trade prices don't matter). The server fetches Hardcore prices alongside the league's.
- Two new quiet looks: Whisper (almost silent, nearly colorless) and Clear Calm (Clear Sight's color-blind-safe palette, made minimal and quiet). "Easy to see" and "Calm and quiet" now come right after our signature looks in the editor.

### 2026-12-07: price rules and a shorter footer credit

- Price rules (Editor > Themes): for currency, omens, essences, distilled emotions, catalysts, fragments, and runes and soul cores, hide what is worth less than a price and show as top tier what is worth more, in Exalted Orbs, using today's prices. One click fills in suggested values for your strictness. Rarely traded items are left alone, and your own tier moves still win. The rules work even with live tier sorting turned off.
- Footer: "the base filter on this site are by the base filter, used as-is. Everything else is made by poe2filters.com." The full credits stay on the Credits page and inside every filter file.

### 2026-12-07: 28 app-style looks and sound packs

- 14 new light and dark look pairs in a new "App and editor themes" family: Studio Glass, Pane, Forged (our website's own look), Clay, Repo, Vampire, Neon Metro, Wingman, Dialogue, Blueprint, Blank Canvas, Sunfade, Polar and Campfire. The MIT-licensed palettes are credited in each filter's CREDITS. 53 looks in all, every one passing the text contrast check.
- Sounds for every filter: pick a sound pack (One Tone, Two Tone, A Sound for Every Kind, Soft and Low, Stream Friendly, Big Drops Only, Hear Everything) or the look's own sounds, and pick the alert for each rank or kind of drop yourself. Packs use the game's own 16 alert sounds. All sounds off is still one click in Themes.
- Ready-made filters: each new look at IV Torch (168 in all).

### 2026-12-07: our own rule format in every filter file

- Filters in a poe2filters.com look are now written in our own format, not only with our own header: every rule starts with `# [kind rank] type / tier` (for example `# [currency A] currency / a`), bodies use four-space indentation, and each rule lists what it matches first, then colors, size, map icon, beam and sound in a fixed order. The header explains how to read it.
- Rules stay in the same order and match exactly the same items (conditions are only reordered inside a rule, where order makes no difference). The editor and imports read both our format and the base's. Filters in the base's own look keep his format.

### 2026-12-07: 25 poe2filters.com looks, first in the editor

- The editor's Filter style section now shows poe2filters.com's own looks first, grouped by mood: Signature, Dark and moody, Bright and regal, Vivid and neon, Earth and nature, Easy to see, Calm and quiet, Loud and bold. the base's styles (Normal, Aura, Cobalt, Custom Sounds, Dark Mode, Mythic, Vaal, Zen) are still there, in their own group below.
- 18 new looks: Obsidian Edge, Abyssal Tide, Gravelight, Royal Court, Solar Crown, Parchment (our only light look), Petalfall, Neon Rift, Toxic Bloom, Stormcall, Desert Saffron, Harvest Moon, Clear Sight Blue-Yellow (tritanopia), Monochrome, Big Print, Moonlit Hush, Warhorn and Broadcast.
- Every label in every look passes the 4.5:1 text contrast check (WCAG AA) against its own background.
- 140 ready-made filters: each new look at II Brazier, IV Torch and V Candle.

### 2026-12-07: live currency prices

- Our filters sort currency, omens, essences, distilled emotions, catalysts, fragments, runes and soul cores by today's trade prices (fetched hourly by the server). A currency that becomes valuable shows as valuable the same day. Only the base's value tiers (S to E) are re-sorted: nothing he hides is shown, nothing he shows is hidden, thinly traded prices are ignored, and your own tier moves always win.
- The site's own filters are rebuilt once a day with the day's prices (a patch version, only when something moved). Editor › Themes › Currency tiers: live prices or the base's.

### 2026-12-07: poe2filters.com's own filter looks

- Every filter made on the site now has its own look: seven original looks (Emberforge, Arcane Night, Frostbound, Wildwood, Clear Sight for color-blind players, Ashen Minimal, Blood Moon), with our own colors, label sizes, beams, map icons, sounds, header, section layout and credits. Quiet, loud and minimal options. the base's original look is still one click away.
- 85 ready-made filters by poe2filters.com: every look at every common strictness, a campaign and a mapping filter for every class, an endgame filter for all 20 ascendancies, and filters for SSF, racing, crafting, bossing, quiet farming, loud mapping, minimal mapping, color-blind leveling, large labels and streaming.
- Honest credits: the base filter is credited on his own filters, and on ours for the item tiers we still take from his filter (MIT notice kept in every file). The site footer no longer says the base filters are the base's.
- Editor: pick the look in Themes. Home page preview: switch between looks.

### 2026-12-07 (every editor tab in the site's look)
- **Tier Lists:** tier columns are dark panels with a colored edge instead of solid color bars; group names are small gold titles, so items stand out.
- **Custom Rules:** examples of what a rule can do when you have none yet; the free-text boxes are framed.
- **Cosmetic, Changelog, Settings:** a heading and a short explanation at the top of each, framed panels, no repeated headings, readable input widths.
- **The editor waits and tries again** when the server is busy, instead of stopping with "couldn't start". If it still can't, a Try again button appears.

### 2026-12-07 (pickers and shared modules)
- **"Where are you in the game?" and "Filter style" look like the class picker:** the chosen stage or style large in gold, with what it does, and a row of medallions to pick from. Strictness and game mode sit right in the stage panel.
- **Share your modules:** publish a module from the Advanced tab (with your publisher profile). Other players add it to their filter from Advanced › Community modules, or with "Add to my filter" on its page.
- Each rule group on the Rules tab has its own small icon.
- Tiered label styles are lined up neatly.

### 2026-12-07 (editor, everything in one place)
- **Rules tab** now groups the base's sections under Currency & Rewards, Endgame, Campaign and Miscellaneous, in a list that stays beside you while you scroll.
- **Click any drop in the Preview** to edit the rule that shows it: show or hide, colors, size, beam, map icon, sound.
- **New Advanced tab:** save parts of your changes as modules and add them to any other filter; test any .filter file from your computer (syntax, what it's built on, what it changes); see your filter's structure.
- **Get started** cards at the top of Presets, and a Game mode switch (Trade league or Solo Self-Found).
- Your changes list now includes global edits and custom rules, each with Undo.
- The Filter Output's line count and syntax check are back to the same size as the controls next to them.

### 2026-12-07 (more customization)
- **New Themes tab.** One-click edits for the whole filter: back to the game's default sizes, colors, sounds, map icons or beams; every label at the biggest size; all sizes bigger or smaller; sizes squeezed into a range; see-through backgrounds. Your own looks still win over them.
- **Global filter themes:** looks shared by many rules (e.g. one used by 33 rules), listed together. Change one and every rule using it changes.
- **Your endgame build** (Presets): pick the weapons and off-hands you use, and their rares always show in maps with a gold border. Optionally hide normal and magic weapons you don't use. Independent from the campaign class.
- Rules tab: Reset a whole group at once.

### 2026-12-07 (look and story)
- **The home page tells the story** of PoE2 Filters, chapter by chapter, from the first updater to sharing without accounts.
- **The preview looks more like the game:** loot piles up in tight columns next to your character, with beams falling onto the labels. Switch to stacked rows with the button in the corner. New "Proximity label glow" option; bigger ground tiles under the scene. On the home page, switch the base's strictness, style and game stage.
- **One look for text:** every heading uses the same Cinzel style as the home page title, and text is a comfortable 18px everywhere.
- **Editor:** the Filter Output panel on the side no longer covers the editor or hides under the header, and long lines wrap so you can read the whole file. New look for the game stages, strictness, filter styles (with four sample labels and a description each) and customize styles.
- **Desktop app:** bring your publisher key into the app (kept in your system keychain).

### 2026-12-07 (publishing)
- **Publish filters without an account.** The first time you publish, pick a display name and an avatar: you get a private publisher key, saved in your browser. Back it up (download or copy); it's the only way to update or remove your filters. Use it in another browser with "Use a key I already have". Your filters show your name with a short tag, like Ziggy #4f2a, so nobody can pass as you.
- **Your publisher page** (poe2filters.com/publisher): change your name or avatar, back up or replace your key, see and remove your filters, or delete your profile. Everyone has a public page listing their filters.
- **Rate and report any filter**, no account needed (one rating per person; rate again to change it).
- Open your own filter in the editor from its page, and Publish makes a new version of it.
- Privacy policy and terms updated for publisher profiles.

### 2026-12-07 (later)
- **Your filters say who made them.** Every filter made here starts with a PoE2 Filters header: its name, its version (starts at 0.1.0), PoE2 Filters as author and you as co-author, and links to poe2filters.com. Set the version, co-author and a description in the editor under Settings › Filter details. the base filter is credited at the end of the header, with his MIT license notice, as his license requires. the base's own outside links are no longer in filters made here.
- **One look everywhere.** The editor now has the same header, fonts, colors, buttons and footer as the rest of the site. Contact, privacy and terms are part of the site too, and unknown addresses show the site's own "Page not found".
- **Class picker like the game's site:** the chosen class in large gold letters, and round bronze medallions to pick from (in the editor, the first-visit questions and the publish page).
- **Same tab title everywhere:** "PoE2 Filters - Path of Exile 2 Custom Loot Filter Generator", also on the desktop app's window.
- Contact page: removed the real-money trading section (also from the terms). Privacy policy and terms now describe the site as it is: no accounts, filters stay in your browser.

### 2026-12-07
- **A new loot preview everywhere.** Drops lie scattered on the ground the way they do in game, labels make room for each other, beams glow up from the drops, and a minimap shows the map icons. Names use the game's rarity colors. Hover a label to see which rule shows it, click to hear its alert, hold Alt (or tick "Show hidden items") to see what the filter hides. The editor's Preview tab now shows the same scene.
- **Nicer grounds** to check your labels on: dark cave, woods, bright desert, snow, jungle and a busy fight, or your own screenshot.
- **The home page** shows the base filter on a map's worth of drops.
- **No sign-in.** Nothing asks you to sign in with your Path of Exile account. Your filters stay in your browser; download them or save them straight into your game folder.
- **Editor:** version history (restore an older version), three quick questions on your first visit, "What moved" in the base's newest release, and "Undo all changes" now also resets mod lists and font size.
- About page wording.
