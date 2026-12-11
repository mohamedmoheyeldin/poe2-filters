#!/usr/bin/env node
/**
 * Illustrations for /console: one simple drawing per screen a console player passes through, in the
 * site's palette. They are drawings, not screenshots: pathofexile.com's real pages look different
 * and may change, so the drawings show only the labels to look for.
 * Output: cloud/public/img/console/step-*.svg      node design/console-steps.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "cloud/public/img/console");
const W = 640, H = 400;
const C = { bg: "#110f0d", frame: "#1c1916", bar: "#2a2622", line: "#403a33", text: "#beb29e", dim: "#8a7f70", strong: "#f4eee3", gold: "#c9a058", goldHi: "#e8c27a", ink: "#14110d", field: "#0d0b09", tv: "#0a0908", ok: "#7fbf7f" };
const esc = (s) => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const FONT = `font-family="Inter, system-ui, sans-serif"`;

const text = (x, y, s, { size = 14, fill = C.text, weight = 400, anchor = "start", mono = false } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}" ${mono ? 'font-family="ui-monospace, monospace"' : FONT}>${esc(s)}</text>`;
const rect = (x, y, w, h, { fill = C.bar, stroke = C.line, r = 6, sw = 1 } = {}) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const button = (x, y, w, label, primary = false) =>
  rect(x, y, w, 32, primary ? { fill: C.gold, stroke: C.goldHi } : { fill: C.bar, stroke: C.line }) +
  text(x + w / 2, y + 21, label, { size: 13, weight: 600, anchor: "middle", fill: primary ? C.ink : C.strong });
/** A gold ring and arrow pointing at what to click. */
const point = (x, y, w, h) =>
  `<rect x="${x - 5}" y="${y - 5}" width="${w + 10}" height="${h + 10}" rx="9" fill="none" stroke="${C.goldHi}" stroke-width="2.5" stroke-dasharray="6 4"/>`;
const lines = (x, y, n, w, gap = 14) => Array.from({ length: n }, (_, i) => rect(x, y + i * gap, w * (0.55 + ((i * 37) % 45) / 100), 6, { fill: C.line, stroke: "none", r: 3 })).join("");

/** A browser window with an address bar. */
function browser(url, body) {
  return rect(16, 16, W - 32, H - 32, { fill: C.frame, stroke: C.line, r: 12 }) +
    `<circle cx="38" cy="38" r="5" fill="${C.line}"/><circle cx="54" cy="38" r="5" fill="${C.line}"/><circle cx="70" cy="38" r="5" fill="${C.line}"/>` +
    rect(90, 26, W - 130, 24, { fill: C.field, stroke: C.line, r: 12 }) + text(106, 43, url, { size: 12, fill: C.dim }) +
    `<line x1="16" y1="60" x2="${W - 16}" y2="60" stroke="${C.line}"/>` + body;
}
/** A TV with the game's options. */
function tv(body) {
  return rect(24, 16, W - 48, H - 64, { fill: C.tv, stroke: C.line, r: 14, sw: 3 }) +
    `<rect x="${W / 2 - 50}" y="${H - 46}" width="100" height="8" rx="4" fill="${C.line}"/><rect x="${W / 2 - 90}" y="${H - 38}" width="180" height="6" rx="3" fill="${C.bar}"/>` + body;
}

const STEPS = {
  "1-pick": browser("poe2filters.com/filters", [
    text(40, 92, "Filters", { size: 22, fill: C.strong, weight: 600 }),
    ...[0, 1, 2].map((i) => rect(40 + i * 190, 112, 176, 130, { fill: C.bar }) + rect(52 + i * 190, 124, 152, 56, { fill: C.field, stroke: "none" }) + lines(52 + i * 190, 192, 3, 140)),
    point(40, 112, 176, 130),
    text(40, 280, "Pick a filter that fits your build,", { size: 15, fill: C.strong }),
    text(40, 302, "or make your own in the editor.", { size: 15, fill: C.strong }),
    button(40, 324, 150, "Customize it", true), button(202, 324, 120, "Download"),
  ].join("")),
  "2-export": browser("poe2filters.com/editor", [
    text(40, 92, "Editor", { size: 22, fill: C.strong, weight: 600 }),
    rect(40, 108, 300, 210, { fill: C.bar }), lines(56, 124, 9, 260, 20),
    rect(360, 108, 240, 168, { fill: C.frame, stroke: C.gold }),
    text(376, 134, "Download .filter file", { size: 13 }), text(376, 162, "Export this filter's settings", { size: 13 }),
    rect(368, 176, 224, 30, { fill: C.bar, stroke: "none" }), text(376, 196, "For Xbox or PlayStation", { size: 13, fill: C.strong, weight: 600 }),
    point(368, 176, 224, 30),
    text(376, 232, "Copy the filter text", { size: 13 }), text(376, 258, "Back up everything", { size: 13, fill: C.dim }),
    button(360, 290, 110, "Export ▴"), button(480, 290, 120, "Share"),
  ].join("")),
  "3-copy": browser("poe2filters.com/editor", [
    rect(80, 84, 480, 280, { fill: C.frame, stroke: C.gold, r: 10 }),
    text(104, 116, "Use this filter on Xbox or PlayStation", { size: 17, fill: C.strong, weight: 600 }),
    lines(104, 134, 2, 420),
    text(104, 184, "1  Link your console on pathofexile.com", { size: 13 }),
    text(104, 212, "2", { size: 13 }), button(124, 194, 190, "Copy the filter text", true), point(124, 194, 190, 32),
    text(330, 215, "Copied ✓", { size: 13, fill: C.ok, weight: 600 }),
    text(104, 254, "3  Paste it under Item Filters", { size: 13 }),
    text(104, 282, "4  Pick it in game", { size: 13 }),
    text(104, 334, "The whole filter is now on your clipboard.", { size: 13, fill: C.dim }),
  ].join("")),
  "4-link": browser("pathofexile.com › Manage Account", [
    text(40, 92, "Manage Account", { size: 22, fill: C.strong, weight: 600 }),
    rect(40, 108, 560, 70, { fill: C.bar }), lines(56, 126, 3, 420),
    text(40, 210, "Secondary Login", { size: 16, fill: C.goldHi, weight: 600 }),
    rect(40, 222, 560, 48, { fill: C.bar }), text(56, 251, "PlayStation (Sony)", { size: 14, fill: C.strong }), button(500, 230, 88, "Connect", true),
    rect(40, 278, 560, 48, { fill: C.bar }), text(56, 307, "Xbox (Microsoft)", { size: 14, fill: C.strong }), button(500, 286, 88, "Connect", true),
    point(500, 230, 88, 88),
    text(40, 352, "Connect the one you play on, once.", { size: 13, fill: C.dim }),
  ].join("")),
  "5-item-filters": browser("pathofexile.com › your profile › Item Filters", [
    rect(40, 76, 560, 56, { fill: C.bar }), `<circle cx="70" cy="104" r="16" fill="${C.line}"/>`, text(96, 110, "YourName", { size: 16, fill: C.strong, weight: 600 }),
    ...["Characters", "Item Filters", "Forum posts"].map((t, i) => text(40 + i * 130, 162, t, { size: 14, fill: i === 1 ? C.goldHi : C.text, weight: i === 1 ? 600 : 400 })),
    `<line x1="40" y1="172" x2="600" y2="172" stroke="${C.line}"/>`, `<line x1="170" y1="172" x2="262" y2="172" stroke="${C.goldHi}" stroke-width="3"/>`,
    point(166, 144, 100, 26),
    rect(40, 190, 400, 44, { fill: C.bar }), text(56, 217, "Your filters appear here", { size: 13, fill: C.dim }),
    button(460, 196, 140, "Create filter", true), point(460, 196, 140, 32),
    lines(40, 262, 4, 520, 18),
  ].join("")),
  "6-paste": browser("pathofexile.com › Item Filters › new", [
    text(40, 88, "Name", { size: 12, fill: C.dim }), rect(40, 102, 270, 30, { fill: C.field }), text(52, 122, "poe2filters Torch", { size: 13, fill: C.strong }),
    text(330, 88, "Game", { size: 12, fill: C.dim }), rect(330, 102, 130, 30, { fill: C.field }), text(342, 122, "Path of Exile 2", { size: 13, fill: C.strong }),
    text(476, 88, "Platform (if asked)", { size: 12, fill: C.dim }), rect(476, 102, 124, 30, { fill: C.field }), text(488, 122, "PlayStation", { size: 13, fill: C.strong }),
    point(330, 102, 270, 30),
    text(40, 158, "Filter", { size: 12, fill: C.dim }), rect(40, 166, 560, 140, { fill: C.field }),
    text(54, 188, "#=====  PoE2 Filters · made on poe2filters.com  =====", { size: 11, fill: C.gold, mono: true }),
    text(54, 206, "Show", { size: 11, fill: C.text, mono: true }), text(54, 222, "    Class == \"Currency\"", { size: 11, fill: C.dim, mono: true }),
    text(54, 238, "    SetTextColor 255 207 74", { size: 11, fill: C.dim, mono: true }), text(54, 254, "    PlayAlertSound 1 300", { size: 11, fill: C.dim, mono: true }), text(54, 278, "… (paste the whole text: Ctrl+V)", { size: 11, fill: C.dim, mono: true }),
    point(40, 166, 560, 140),
    text(40, 340, "Keep it private (only you see it)", { size: 13 }),
    button(500, 320, 100, "Save", true),
  ].join("")),
  "7-in-game": tv([
    text(64, 66, "OPTIONS", { size: 18, fill: C.goldHi, weight: 700 }),
    ...["Graphics", "Audio", "Game", "Controls"].map((t, i) => text(64 + i * 110, 100, t, { size: 14, fill: i === 2 ? C.strong : C.dim, weight: i === 2 ? 600 : 400 })),
    `<line x1="64" y1="110" x2="${W - 64}" y2="110" stroke="${C.line}"/>`, `<line x1="284" y1="110" x2="330" y2="110" stroke="${C.goldHi}" stroke-width="3"/>`,
    text(64, 146, "Item Filter", { size: 15, fill: C.strong }),
    rect(260, 128, 300, 30, { fill: C.bar, stroke: C.gold }), text(274, 148, "poe2filters Torch", { size: 14, fill: C.strong }), text(540, 148, "▾", { size: 14, fill: C.gold }),
    point(260, 128, 300, 30),
    rect(260, 162, 300, 92, { fill: C.frame }), text(274, 184, "(default)", { size: 13, fill: C.dim }),
    rect(262, 194, 296, 26, { fill: C.bar, stroke: "none" }), text(274, 212, "poe2filters Torch", { size: 13, fill: C.strong, weight: 600 }), text(274, 242, "another filter", { size: 13, fill: C.dim }),
    text(64, 300, "Pick it, then save. It works from the next area you load.", { size: 13, fill: C.dim }),
  ].join("")),
  "8-update": browser("pathofexile.com › Item Filters", [
    rect(40, 80, 560, 56, { fill: C.bar }), text(56, 106, "poe2filters Torch", { size: 15, fill: C.strong, weight: 600 }), text(56, 124, "Path of Exile 2 · private", { size: 12, fill: C.dim }),
    button(500, 92, 88, "Edit", true), point(500, 92, 88, 32),
    text(40, 172, "1  Copy the new version on poe2filters.com", { size: 14, fill: C.strong }),
    text(40, 202, "2  Edit your filter here", { size: 14, fill: C.strong }),
    text(40, 232, "3  Select all the old text (Ctrl+A), paste over it (Ctrl+V)", { size: 14, fill: C.strong }),
    text(40, 262, "4  Save. Same name, so the game keeps using it.", { size: 14, fill: C.strong }),
    rect(40, 290, 560, 50, { fill: C.frame, stroke: C.gold }), text(56, 320, "Tip: keep the name the same and you never have to re-pick it in game.", { size: 13, fill: C.goldHi }),
  ].join("")),
};

fs.mkdirSync(OUT, { recursive: true });
for (const [name, body] of Object.entries(STEPS)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img"><rect width="${W}" height="${H}" fill="${C.bg}"/>${body}</svg>\n`;
  fs.writeFileSync(path.join(OUT, `step-${name}.svg`), svg);
}
console.log(`Wrote ${Object.keys(STEPS).length} illustrations to ${path.relative(ROOT, OUT)}`);
