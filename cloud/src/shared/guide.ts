/**
 * The install guide's facts, shared by the /guide page (web/src/pages/guide.tsx) and the page's
 * search data (cloud/src/seo.ts), so the FAQ people read and the FAQ search engines see match.
 */
import { STRICTNESS, type Strictness } from "./lists";

export const FAQ: [string, string][] = [
  ["Where do I put a loot filter file?", "On Windows, put the .filter file in Documents\\My Games\\Path of Exile 2. On Linux with Steam (Proton) it's inside the game's compatdata folder under the same My Games path. Then in the game open Options, Game, Item Filter, pick it from the list and press the reload button next to it. Or type /itemfilter followed by the file name (without .filter) in chat."],
  ["Which strictness should I pick?", "Use Regular or Semi-Strict for the campaign. In maps, use Strict until you own about 5 Divine Orbs worth of items, then Very Strict. Go stricter when the screen feels busy, and looser when you're short of currency. The chooser on this page picks one for you."],
  ["How do I see items the filter hides?", "Hold Alt on PC (or press L3 on a controller) to show every hidden item for as long as you hold it. Nothing is ever deleted: hidden items are still on the ground."],
  ["Do filters work on PlayStation and Xbox?", "Consoles can't load files. A console player puts a filter on their pathofexile.com account from a PC or phone, and it appears in the game's filter list. The console guide shows every step."],
  ["How do I keep my filter up to date?", "Prices and new items change during a league. The desktop app updates your filter in the background for free. On the website, download it again after an update, or open it in the editor and save straight into your game folder."],
  ["My filter doesn't show up in the game. What now?", "Check the file ends in .filter and not .filter.txt (turn on file name extensions in Windows Explorer), that it's directly in the Path of Exile 2 folder and not in a subfolder, and press the reload button next to the filter list."],
  ["Will a filter hide something valuable?", "Stricter filters hide cheap currency and plain gear on purpose, which is the point. Items the filter doesn't know yet, such as new items after a patch, always show. If you miss something, drop one strictness level or hold Alt."],
  ["Are the filters ready for Path of Exile 2 1.0?", "Yes. On launch day (11 December 2026) the Duelist and Shadow get their own ready-made filters for the campaign, maps and every ascendancy, and prices switch to the Conquerors of Wraeclast league on their own. Sword, dagger and trap rules turn on as soon as NeverSink releases his 1.0 filter, so a filter never breaks on items the game doesn't have yet. The desktop app updates your filter by itself; on the website, download it again after the update."],
  ["Is it free?", "Yes. Every filter, the editor, the desktop app and automatic updates are free, with no ads and no trackers."],
];

export type Stage = "campaign" | "early-maps" | "endgame";

/** The strictness to start with, from where you are and roughly how many Divine Orbs you own. */
export function suggestStrictness(stage: Stage, divines: number): Strictness {
  if (stage === "campaign") return divines >= 5 ? "semi-strict" : "regular";
  if (stage === "early-maps") return divines >= 5 ? "strict" : "semi-strict";
  if (divines >= 100) return "uber-strict";
  if (divines >= 5) return "very-strict";
  return "strict";
}

/** One step looser and one step stricter, for "too busy" or "missing currency". */
export function neighbours(s: Strictness): { looser: Strictness | null; stricter: Strictness | null } {
  const i = STRICTNESS.indexOf(s);
  return { looser: i > 0 ? STRICTNESS[i - 1] : null, stricter: i < STRICTNESS.length - 1 ? STRICTNESS[i + 1] : null };
}
