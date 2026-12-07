/**
 * Small line icons for rule groups in the Rules tab (our own drawings, 24x24, gold strokes).
 * A group gets the icon whose words match its name, type or section first.
 */
const ICONS: [RegExp, string][] = [
  [/gold/i, "M4 17c0-2 3.6-3 8-3s8 1 8 3-3.6 3-8 3-8-1-8-3zM6 14c0-1.7 2.7-2.6 6-2.6s6 .9 6 2.6M8 11c0-1.4 1.8-2.2 4-2.2s4 .8 4 2.2"],
  [/rune|soul core|socketable|talisman/i, "M12 3l6 4v10l-6 4-6-4V7zM12 8v8M9.5 10.5l5 3M14.5 10.5l-5 3"],
  [/gem/i, "M7 4h10l4 5-9 11L3 9zM3 9h18M9 4l3 5 3-5M12 9v11"],
  [/waystone|map|tablet|fragment|splinter|key/i, "M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14"],
  [/flask/i, "M10 3h4M10 3v5l-4 8a3 3 0 0 0 2.7 4.4h6.6A3 3 0 0 0 18 16l-4-8V3M7.5 14h9"],
  [/charm/i, "M12 4a4 4 0 0 1 4 4c0 3-4 5-4 9 0-4-4-6-4-9a4 4 0 0 1 4-4zM12 17v3M9 20h6"],
  [/jewel/i, "M12 3l7 9-7 9-7-9zM5 12h14M12 3v18"],
  [/unique/i, "M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"],
  [/ring|amulet|jewellery|belt/i, "M12 8a6 6 0 1 0 .01 0zM9 4h6l-1.5 4h-3z"],
  [/weapon|bow|crossbow|mace|spear|staff|sceptre|wand|quarterstaff|sword/i, "M5 19l10-10M14 4l6 6-2 2-6-6zM4 16l4 4M3 21l2-2"],
  [/armour|armor|gear|helmet|glove|boot|shield|buckler|body|rare|exotic|exceptional|crafting|bases|normal|magic|hide layer|decorator|unidentified/i, "M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6zM12 7v10M8.5 10h7"],
  [/currency|orb|essence|omen|catalyst|emotion|distilled|scroll|shard|chancing|salvag/i, "M12 3a9 9 0 1 0 .01 0zM12 6.5a5.5 5.5 0 1 0 .01 0zM12 9.5v5M9.5 12h5"],
  [/relic|quest|leveling|levelling/i, "M6 20V8l6-5 6 5v12zM10 20v-5h4v5M9 10h6"],
];
const FALLBACK = "M4 4h16v16H4zM8 9h8M8 13h8M8 17h5";

export function groupIcon(words: string, size = 26): SVGSVGElement {
  const d = ICONS.find(([re]) => re.test(words))?.[1] ?? FALLBACK;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("group-icon");
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", d);
  p.setAttribute("fill", "none");
  p.setAttribute("stroke", "currentColor");
  p.setAttribute("stroke-width", "1.6");
  p.setAttribute("stroke-linejoin", "round");
  p.setAttribute("stroke-linecap", "round");
  svg.append(p);
  return svg;
}
