#!/usr/bin/env node
/**
 * Low-fidelity wireframes of the key flows, drawn as SVG from the plain data below, so a flow can
 * change in one edit. Output: cloud/public/img/design/flow-*.svg (shown on /design and in
 * docs/design-system/flows.md).   node design/wireframes.mjs
 *
 * A screen is a list of boxes on a 12-column, 16-row grid: [col, row, cols, rows, label, kind].
 * kind: "bar" (header/footer), "title", "box" (a panel), "cta" (the one primary action), "img"
 * (a preview or picture), "line" (a row of text), "chip" (a small choice).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "cloud/public/img/design");

const SHELL = [[0, 0, 12, 1, "Header · Get a filter", "bar"], [0, 15, 12, 1, "Footer", "bar"]];
const FLOWS = {
  "get-a-filter": {
    title: "Get a filter (a new player, under a minute)",
    screens: [
      { name: "1 · Home", note: "One promise, one button", boxes: [...SHELL, [1, 2, 7, 2, "Loot filters for PoE2, free", "title"], [1, 5, 3, 1, "Get a filter", "cta"], [1, 7, 10, 7, "Loot preview (live)", "img"]] },
      { name: "2 · Editor, Simple", note: "Three choices, all with defaults", boxes: [...SHELL, [1, 2, 10, 1, "Presets · Themes · Preview · Settings", "line"], [1, 4, 3, 3, "Stage", "chip"], [4.5, 4, 3, 3, "Strictness", "chip"], [8, 4, 3, 3, "Class", "chip"], [1, 8, 10, 6, "Preview updates as you pick", "img"]] },
      { name: "3 · Preview", note: "See it before you trust it", boxes: [...SHELL, [1, 2, 10, 9, "Loot on the ground: beams, labels, Hold Alt", "img"], [1, 12, 6, 2, "What changed vs. base", "box"], [8, 12, 3, 2, "Download", "cta"]] },
      { name: "4 · Done", note: "Where the file goes, and how to keep it fresh", boxes: [...SHELL, [1, 2, 10, 2, "Saved: put it in your PoE2 folder", "title"], [1, 5, 10, 3, "Step by step, with the path to copy", "box"], [1, 9, 10, 3, "Keep it updated: desktop app", "box"], [1, 13, 4, 1, "Get the app", "cta"]] },
    ],
  },
  "browse-and-share": {
    title: "Find, customize and save a filter",
    screens: [
      { name: "1 · Filters", note: "Every look, class and strictness", boxes: [...SHELL, [1, 2, 10, 1, "Search · tags · strictness", "line"], [1, 4, 3, 5, "Card", "box"], [4.5, 4, 3, 5, "Card", "box"], [8, 4, 3, 5, "Card", "box"], [1, 10, 3, 4, "Card", "box"], [4.5, 10, 3, 4, "Card", "box"], [8, 10, 3, 4, "Card", "box"]] },
      { name: "2 · A filter", note: "Preview, credit, versions, what changed", boxes: [...SHELL, [1, 2, 7, 2, "Name · look · strictness", "title"], [8.3, 2, 2.7, 1, "Download", "cta"], [8.3, 3.5, 2.7, 1, "Customize", "chip"], [1, 5, 10, 5, "Preview", "img"], [1, 11, 5, 3, "Changes", "box"], [6.5, 11, 4.5, 3, "Versions", "box"]] },
      { name: "3 · Customize", note: "Editor opens on that filter", boxes: [...SHELL, [1, 2, 10, 1, "Simple | Advanced", "line"], [1, 4, 4, 10, "Tiers and rules", "box"], [5.5, 4, 5.5, 10, "Preview", "img"]] },
      { name: "4 · Save", note: "To the game folder, a file, or a share link", boxes: [...SHELL, [1, 2, 10, 2, "Save your filter", "title"], [1, 5, 10, 1, "Name", "line"], [1, 7, 10, 2, "Where the file goes, step by step", "box"], [1, 10, 5, 1, "Save to game folder", "cta"], [6.5, 10, 4.5, 1, "Copy share link", "chip"]] },
    ],
  },
  "desktop-app": {
    title: "Stay up to date with the desktop app",
    screens: [
      { name: "1 · First run", note: "Finds the game folder itself", boxes: [[0, 0, 12, 1, "Title bar", "bar"], [1, 2, 10, 2, "PoE2 Filters", "title"], [1, 5, 10, 2, "Filter folder: found ✓", "box"], [1, 8, 10, 3, "Pick a filter (or sign in to sync yours)", "box"], [1, 12, 4, 1, "Install", "cta"]] },
      { name: "2 · Installed", note: "One line on what happened", boxes: [[0, 0, 12, 1, "Title bar", "bar"], [1, 2, 10, 2, "Up to date", "title"], [1, 5, 10, 3, "Installed filters, last checked", "box"], [1, 9, 10, 2, "Check every … · start with Windows", "box"]] },
      { name: "3 · An update", note: "Quiet: no pop-ups mid-map", boxes: [[0, 0, 12, 1, "Title bar", "bar"], [1, 2, 10, 2, "New item tiers", "title"], [1, 5, 10, 4, "Your changes re-applied · 1 needs a look", "box"], [1, 10, 3, 1, "Review", "cta"], [5, 10, 3, 1, "Later", "chip"]] },
    ],
  },
  "page-anatomy": {
    title: "Page anatomy (every site page)",
    screens: [
      { name: "Any page", note: "Header, title band, stacked sections, footer", boxes: [...SHELL, [0, 1, 12, 3, "PageHeader: kicker · h1 · lead · actions", "title"], [1, 4.5, 10, 1, "Section h2 + lead", "line"], [1, 6, 4.7, 3.5, "Panel", "box"], [6.3, 6, 4.7, 3.5, "Panel", "box"], [1, 10.5, 10, 1, "Section h2 + lead", "line"], [1, 12, 10, 2.5, "Panel", "box"]] },
    ],
  },
};

const C = { bg: "#110f0d", screen: "#1c1916", line: "#403a33", box: "#2a2622", text: "#beb29e", strong: "#f4eee3", gold: "#c9a058", goldFill: "#987136", img: "#241f1a" };
const SW = 300, SH = 400, GAP = 56, PAD = 32, CELL = SW / 12, ROW = (SH - 0) / 16;
const esc = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

function box([c, r, w, h, label, kind]) {
  const x = c * CELL, y = r * ROW, bw = w * CELL, bh = h * ROW;
  const fill = { bar: C.box, title: "none", box: C.box, cta: C.goldFill, img: C.img, line: "none", chip: C.box }[kind];
  const stroke = { cta: C.gold, img: C.line, chip: C.gold, title: "none", line: "none" }[kind] ?? C.line;
  const color = kind === "cta" ? "#fff" : kind === "title" ? C.strong : C.text;
  const size = kind === "title" ? 15 : 12;
  const font = kind === "title" ? "Cinzel, Georgia, serif" : "Inter, Arial, sans-serif";
  let s = `<rect x="${x + 3}" y="${y + 3}" width="${bw - 6}" height="${bh - 6}" rx="${kind === "chip" || kind === "cta" ? 6 : 8}" fill="${fill}" stroke="${stroke}"${kind === "img" ? ' stroke-dasharray="4 4"' : ""}/>`;
  if (kind === "img") s += `<path d="M${x + 3} ${y + bh - 3} L${x + bw - 3} ${y + 3} M${x + 3} ${y + 3} L${x + bw - 3} ${y + bh - 3}" stroke="${C.line}" stroke-width="0.6"/>`;
  if (kind === "line") s += `<rect x="${x + 3}" y="${y + bh / 2 + 7}" width="${bw * 0.7}" height="2" fill="${C.line}"/>`;
  const tx = kind === "title" || kind === "line" ? x + 8 : x + bw / 2;
  const anchor = kind === "title" || kind === "line" ? "start" : "middle";
  s += `<text x="${tx}" y="${y + bh / 2 + 4}" fill="${color}" font-family="${font}" font-size="${size}" font-weight="${kind === "cta" ? 600 : 400}" text-anchor="${anchor}">${esc(label)}</text>`;
  return s;
}

function flowSvg(flow) {
  const n = flow.screens.length;
  const W = PAD * 2 + n * SW + (n - 1) * GAP, H = PAD * 2 + 40 + SH + 56;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(flow.title)}">`;
  s += `<rect width="${W}" height="${H}" fill="${C.bg}"/>`;
  s += `<text x="${PAD}" y="${PAD + 18}" fill="${C.strong}" font-family="Cinzel, Georgia, serif" font-size="22">${esc(flow.title)}</text>`;
  flow.screens.forEach((sc, i) => {
    const ox = PAD + i * (SW + GAP), oy = PAD + 40;
    s += `<g transform="translate(${ox} ${oy})"><rect width="${SW}" height="${SH}" rx="12" fill="${C.screen}" stroke="${C.line}"/>${sc.boxes.map(box).join("")}</g>`;
    s += `<text x="${ox}" y="${oy + SH + 24}" fill="${C.gold}" font-family="Cinzel, Georgia, serif" font-size="14">${esc(sc.name)}</text>`;
    s += `<text x="${ox}" y="${oy + SH + 44}" fill="${C.text}" font-family="Inter, Arial, sans-serif" font-size="12">${esc(sc.note)}</text>`;
    if (i < n - 1) {
      const ax = ox + SW + 8, ay = oy + SH / 2;
      s += `<path d="M${ax} ${ay} H${ax + GAP - 16}" stroke="${C.gold}" stroke-width="2"/><path d="M${ax + GAP - 22} ${ay - 6} L${ax + GAP - 14} ${ay} L${ax + GAP - 22} ${ay + 6}" fill="none" stroke="${C.gold}" stroke-width="2"/>`;
    }
  });
  return s + "</svg>\n";
}

fs.mkdirSync(OUT, { recursive: true });
for (const [id, flow] of Object.entries(FLOWS)) {
  fs.writeFileSync(path.join(OUT, `flow-${id}.svg`), flowSvg(flow));
  console.log(`wrote cloud/public/img/design/flow-${id}.svg`);
}
