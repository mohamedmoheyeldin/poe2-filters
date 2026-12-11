/** Small line icons for the tab bar (our own drawings). */
const P: Record<string, string> = {
  presets: "M3 14h14l-2-6H5zM6 8l2-4h4l2 4",
  rules: "M3 5h14M3 10h14M3 15h14M7 3v4M13 8v4M9 13v4",
  tiers: "M3 4h2M3 10h2M3 16h2M8 4h9M8 10h9M8 16h9",
  custom: "M4 16l1-4 9-9 3 3-9 9zM12 5l3 3",
  cosmetic: "M3 3h11v4H3zM14 5h3v5h-8v3M9 13v4",
  themes: "M10 2a8 8 0 1 0 0 16c1 0 1.5-.8 1.2-1.6-.4-1 .3-2 1.3-2H15a3 3 0 0 0 3-3c0-5-3.6-9.4-8-9.4zM6 9h.01M9 6h.01M13 6.5h.01",
  sounds: "M3 7h3l5-4v14l-5-4H3zM14 7a4 4 0 0 1 0 6M16 4.5a7.5 7.5 0 0 1 0 11",
  play: "M6 4l10 6-10 6z",
  search: "M9 3.5a5.5 5.5 0 1 0 .01 0zM13 13l4 4",
  preview: "M1 10s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6zM10 7a3 3 0 1 0 .01 0z",
  close: "M5 5l10 10M15 5L5 15",
  changelog: "M5 2h10v16l-5-4-5 4z",
  settings: "M10 7a3 3 0 1 0 .01 0zM10 1v3M10 16v3M1 10h3M16 10h3M3.5 3.5l2 2M14.5 14.5l2 2M3.5 16.5l2-2M14.5 5.5l2-2",
  help: "M10 1a9 9 0 1 0 .01 0zM7.5 7.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M10 14.5v.5",
  filter: "M2 3h16l-6 7v6l-4 2v-8z",
  advanced: "M3 5h8M15 5h2M3 10h2M9 10h8M3 15h10M17 15h0M11 3v4M5 8v4M13 13v4",
  catCurrency: "M10 2a8 8 0 1 0 .01 0zM10 5a5 5 0 1 0 .01 0zM8 8.5h4M8 11.5h4",
  catEndgame: "M2 5l5-2 6 2 5-2v12l-5 2-6-2-5 2zM7 3v12M13 5v12",
  catCampaign: "M4 16l9-9M11 3l6 6-2 2-6-6zM3 13l4 4M2 18l2-2",
  download: "M10 3v10M6 9l4 4 4-4M3 15v2h14v-2",
  upload: "M10 13V3M6 7l4-4 4 4M3 15v2h14v-2",
  undo: "M7 5L3 9l4 4M3 9h9a5 5 0 0 1 0 10h-2",
  redo: "M13 5l4 4-4 4M17 9H8a5 5 0 0 0 0 10h2",
  chevron: "M5 8l5 5 5-5",
  copy: "M7 7h10v10H7zM13 7V3H3v10h4",
  share: "M15 6a2.5 2.5 0 1 0 0-.01zM5 12.5a2.5 2.5 0 1 0 0-.01zM15 18a2.5 2.5 0 1 0 0-.01zM7.2 11.3l5.6-3.6M7.2 13.7l5.6 3.6",
  up: "M10 16V4M5 9l5-5 5 5",
  reset: "M3 10a7 7 0 1 0 2-5M3 3v4h4",
  folder: "M2 5h6l2 2h8v9H2z",
  monitor: "M2 3h16v11H2zM7 18h6M10 14v4",
  output: "M5 2h7l4 4v12H5zM12 2v4h4M8 10h6M8 13h6",
  catMisc: "M5 10h.01M10 10h.01M15 10h.01M2 3h16v14H2z",
};
export function icon(name: string, size = 16): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("class", "ico");
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", P[name] ?? P.help);
  p.setAttribute("fill", "none");
  p.setAttribute("stroke", "currentColor");
  p.setAttribute("stroke-width", "1.6");
  p.setAttribute("stroke-linecap", "round");
  p.setAttribute("stroke-linejoin", "round");
  svg.append(p);
  return svg;
}
