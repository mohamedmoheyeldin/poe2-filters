/**
 * What's new in the desktop app, newest first: shown on /desktop/whats-new, which the app's
 * "What's new in the app" button opens. Add a release at the top; `build` is the installer's number.
 */
export interface AppRelease { name: string; build: string; date: string; /** As shown. */ summary: string; changes: string[]; note?: string }

export const APP_RELEASES: AppRelease[] = [
  {
    name: "Beta V5",
    build: "0.7.0",
    date: "December 10, 2026",
    summary: "Every filter in the app is now made by poe2filters.com or shared by players, and choosing a filter is smoother.",
    changes: [
      "The app installs only poe2filters.com filters, filters players share there, and your own from the editor.",
      "Filters from the older source are no longer offered. Any the app installed earlier are removed from the game folder on the next update; with Keep my edits on, files you changed stay.",
      "If LootSync was following one of those older filters, it now follows Emberforge until you choose another filter.",
      "Choosing a filter for LootSync keeps the list where it is and confirms the choice right there, with no jump back to the top.",
      "A new app installs nothing until you choose a filter.",
    ],
  },
  {
    name: "Beta V4",
    build: "0.6.0",
    date: "December 10, 2026",
    summary: "LootSync is now at the top of the Filters page, with far fewer choices to make.",
    changes: [
      "LootSync moved from Settings to the top of the Filters page.",
      "Three clear choices: Off, LootSync (Auto) and Manual. With LootSync (Auto) you only choose a filter; Manual opens every option.",
      "Class and Strictness are two separate choices, and each one can be on LootSync (Auto) or fixed.",
      "One place to choose a filter: while LootSync is on, the Filters list is the picker, with a Use button on every filter.",
      "A cleaner view: no character names or area levels, just one line that says LootSync is on.",
    ],
  },
  {
    name: "Beta V3",
    build: "0.5.0",
    date: "December 10, 2026",
    summary: "LootSync: the app keeps your filter at the strictness and class that fit your character.",
    changes: [
      "LootSync replaces Match my character. Your filter is one file named after its look, such as Frostbound Auto, and the app changes what it holds as your character goes from the campaign into maps.",
      "Class and strictness are separate choices. Each one can follow the game (LootSync (Auto)) or stay where you put it: Any class, one class, one strictness, in any combination.",
      "With Class on LootSync (Auto), the app reads your class from the game's log when your character levels up and switches to that class's filter.",
      "Paste a LootSync link from poe2filters.com or the editor and the app sets everything up.",
      "The reload message now also shows inside the app's window, and a button in Settings shows you what the notification looks like.",
      "It still only reads the game's log, never sends anything to the game, and is off until you turn it on. One click on reload in game loads each change.",
    ],
  },
  {
    name: "Beta V2",
    build: "0.4.0",
    date: "December 9, 2026",
    summary: "The app keeps your filters current from the tray, finds filters faster and can match your filter to your character.",
    changes: [
      "Closing the window keeps the app next to the clock (the menu bar on a Mac), so filters keep updating. Turn that off in Settings and closing quits it completely.",
      "A clearer Install box: the exact filter names to pick in game, ready to copy.",
      "Quick picks in the filter list (Campaign, Maps, Endgame and more) and a last-update tag on every filter.",
      "Sound packs are copied next to the filter, so filters with their own sounds work right away.",
      "Match my character: pick any filter and the app makes it stricter as you move from the campaign into maps, with your class on poe2filters.com looks. One click on reload in game loads it. It only reads the game's log, never sends anything to the game, and is off until you turn it on.",
      "The app shows release names only, like Beta V2.",
    ],
  },
  {
    name: "Beta V1",
    build: "0.3.0",
    date: "December 2026",
    summary: "The app now looks like the website and installs any filter from poe2filters.com.",
    changes: [
      "A new look that matches the website.",
      "Three clear pages: Filters, Settings, and About & updates.",
      "Install any filter from poe2filters.com: the site's own filters, community filters, and share links from the editor.",
      "Every filter you install is kept up to date for you.",
      "The app updates itself in the background. No more downloading new versions by hand.",
    ],
    note: "Coming from the first version (0.1.0)? Download Beta V1 once by hand. After that, updates install by themselves.",
  },
  {
    name: "First version",
    build: "0.1.0",
    date: "December 6, 2026",
    summary: "The first public build.",
    changes: [
      "Finds your Path of Exile 2 filter folder and installs ready-made filters into it.",
      "Pick a filter style and a strictness, and the app keeps that filter up to date.",
    ],
  },
];
