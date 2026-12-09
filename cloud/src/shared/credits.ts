/**
 * Everyone whose work the site uses, in one place. Per Eldin (2026-12-07), outside sources are
 * named only in the site footer and on /about#credits, never in look names, taglines or other UI.
 * Each .filter file still carries the notices its license needs (layout.ts CREDITS section).
 */
export interface Credit {
  name: string;
  /** What we use it for, starting lower case (the page capitalizes it). */
  what: string;
  /** License or kind of use, shown as the card's tag. */
  license: string;
  href: string;
  /** Shown as a full card on the Credits page; the others are one line of links under "Built with". */
  main?: boolean;
}

export const CREDITS: Credit[] = [
  { name: "NeverSink", main: true, what: "his own PoE2 filters, listed here unchanged and credited to him wherever they appear", license: "MIT", href: "https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2" },
  { name: "the price source", main: true, what: "today's trade prices, used once a day to move valuable currency, omens, essences, runes and fragments up in the site's own filters. The plan is to switch to Grinding Gear Games' official Currency Exchange data once the developer application is approved", license: "public API", href: "" },
  { name: "Grinding Gear Games", main: true, what: "Path of Exile 2, its item names and its item art. The art loads straight from GGG's own image server and is shown on this website only, never inside a filter", license: "item art © GGG", href: "https://pathofexile2.com" },
  { name: "Untitled UI React", what: "interface components and icons", license: "MIT", href: "https://github.com/untitleduico/react" },
  { name: "React", what: "website framework", license: "MIT", href: "https://react.dev" },
  { name: "React Aria", what: "accessible interface building blocks", license: "Apache-2.0", href: "https://react-spectrum.adobe.com/react-aria/" },
  { name: "Tailwind CSS", what: "styling", license: "MIT", href: "https://tailwindcss.com" },
  { name: "Vite", what: "website build tool", license: "MIT", href: "https://vite.dev" },
  { name: "Tauri", what: "the desktop app", license: "MIT or Apache-2.0", href: "https://tauri.app" },
  { name: "Inter, Cinzel and Alegreya SC", what: "fonts", license: "SIL Open Font License", href: "https://fonts.google.com" },
  { name: "Cloudflare", what: "hosting for the website and filters", license: "service", href: "https://www.cloudflare.com" },
];

/** Color palettes some looks are based on (template.ts `credit`), with the looks that use them. */
export interface PaletteCredit extends Credit {
  looks: string[];
}

export const PALETTE_CREDITS: PaletteCredit[] = [
  { name: "Dracula", what: "colors for Vampire Dark and Vampire Light", license: "MIT", href: "https://draculatheme.com", looks: ["vampiredark", "vampirelight"] },
  { name: "Tokyo Night by enkia", what: "colors for Neon Metro Dark and Neon Metro Light", license: "MIT", href: "https://github.com/enkia/tokyo-night-vscode-theme", looks: ["metrodark", "metrolight"] },
  { name: "Solarized by Ethan Schoonover", what: "colors for Sunfade Dark and Sunfade Light", license: "MIT", href: "https://ethanschoonover.com/solarized/", looks: ["sunfadedark", "sunfadelight"] },
  { name: "Nord by Arctic Ice Studio", what: "colors for Polar Dark and Polar Light", license: "MIT", href: "https://www.nordtheme.com", looks: ["polardark", "polarlight"] },
  { name: "Gruvbox by Pavel Pertsev", what: "colors for Campfire Dark and Campfire Light", license: "MIT", href: "https://github.com/morhetz/gruvbox", looks: ["campfiredark", "campfirelight"] },
  { name: "Catppuccin", what: "colors for Cocoa Dark and Cocoa Light", license: "MIT", href: "https://catppuccin.com", looks: ["cocoadark", "cocoalight"] },
  { name: "Atom One Dark and One Light", what: "colors for Atomic Dark and Atomic Light", license: "MIT", href: "https://github.com/atom/atom/tree/master/packages/one-dark-syntax", looks: ["atomicdark", "atomiclight"] },
  { name: "Rosé Pine", what: "colors for Rosewood Dark and Rosewood Dawn", license: "MIT", href: "https://rosepinetheme.com", looks: ["rosewooddark", "rosewoodlight"] },
  { name: "Everforest", what: "colors for Evergreen Dark and Evergreen Light", license: "MIT", href: "https://github.com/sainnhe/everforest", looks: ["evergreendark", "evergreenlight"] },
  { name: "Kanagawa", what: "colors for Great Wave", license: "MIT", href: "https://github.com/rebelot/kanagawa.nvim", looks: ["greatwave"] },
  { name: "Night Owl by Sarah Drasner", what: "colors for Midnight Owl", license: "MIT", href: "https://github.com/sdras/night-owl-vscode-theme", looks: ["midnightowl"] },
  { name: "Ayu", what: "colors for Sweetfish Dark and Sweetfish Light", license: "MIT", href: "https://github.com/ayu-theme/ayu-colors", looks: ["sweetfishdark", "sweetfishlight"] },
  { name: "Shades of Purple by Ahmad Awais", what: "colors for Ultraviolet", license: "MIT", href: "https://github.com/ahmadawais/shades-of-purple-vscode", looks: ["ultraviolet"] },
  { name: "Cobalt2 by Wes Bos", what: "colors for Cobalt Deep", license: "MIT", href: "https://github.com/wesbos/cobalt2-vscode", looks: ["cobalt"] },
  { name: "SynthWave '84 by Robb Owen", what: "colors for Synthwave", license: "MIT", href: "https://github.com/robb0wen/synthwave-vscode", looks: ["synthwave"] },
  { name: "Okabe and Ito's color-blind-safe colors", what: "the colors of Clear Sight and the other color-blind-safe looks", license: "published color scheme", href: "https://jfly.uni-koeln.de/color/", looks: [] },
];
