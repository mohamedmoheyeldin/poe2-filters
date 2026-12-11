#!/usr/bin/env node
/**
 * Checks poe2filters.com's own item dictionary against Grinding Gear Games' item lists.
 *
 *   node scripts/check-item-names.mjs [static.json] [items.json]
 *
 * With no files, it downloads the two public lists from pathofexile.com (trade2 data/static and
 * data/items). Cloud build machines can't reach that site, so run it on a PC, or pass saved copies.
 *
 * It reports two things:
 *   1. Names in our rules that the game doesn't have. The game refuses a filter with an unknown
 *      BaseType, so the script exits with code 1 when it finds one.
 *   2. Stackable items GGG lists that have no tier of ours yet (new after a patch). They still show
 *      in game through the "new and unknown items" rule; give them a tier in
 *      src/filter/own/dictionary.ts and raise OWN_BASE_VERSION in src/filter/own/rules.ts.
 */
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const UA = "poe2filters-item-check/1.0";
const SOURCES = {
  static: "https://www.pathofexile.com/api/trade2/data/static",
  items: "https://www.pathofexile.com/api/trade2/data/items",
};

async function load(file, url) {
  if (file) return JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, ""));
  const r = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" } });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return r.json();
}

/** Our rules, bundled from the TypeScript sources so this script never drifts from them. */
async function ownRules() {
  const out = join(mkdtempSync(join(tmpdir(), "own-")), "own.mjs");
  await build({
    stdin: {
      contents: 'export { ownBase, OWN_BASE_VERSION } from "./src/filter/own/rules"; export { knownNames } from "./src/filter/own/dictionary";',
      resolveDir: join(here, ".."), loader: "ts",
    },
    bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent",
  });
  return import(pathToFileURL(out).href);
}

const quoted = (s) => [...s.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
/** Labels and placeholders in GGG's list that aren't real items. */
const notAnItem = (name) => /^\[DNT\]|^INCOMPLETE|^\s*$/.test(name);

const [staticFile, itemsFile] = process.argv.slice(2);
const [stat, items, own] = await Promise.all([load(staticFile, SOURCES.static), load(itemsFile, SOURCES.items), ownRules()]);

/** Real items the trade lists leave out because they can't be traded. */
const game = new Set(["Gold"]);
const stackable = new Map(); // name -> GGG's group label
for (const g of stat.result ?? []) {
  for (const e of g.entries ?? []) {
    if (!e.text || notAnItem(e.text)) continue;
    game.add(e.text);
    if (e.id && !String(e.id).startsWith("sep")) stackable.set(e.text, g.label ?? g.id);
  }
}
for (const g of items.result ?? []) for (const e of g.entries ?? []) if (e.type) game.add(e.type);
const gameList = [...game];

// 1. Every name our rules write must exist in the game.
const text = own.ownBase(0);
const missing = new Set();
for (const line of text.split("\n")) {
  const m = /^\s*BaseType(?:\s*(==))?\s*(\S.*)$/.exec(line);
  if (!m) continue;
  for (const name of quoted(m[2])) {
    const ok = m[1] ? game.has(name) : gameList.some((g) => g.includes(name));
    if (!ok) missing.add(name);
  }
}

// 2. Stackable items of the game that have no tier of ours.
const known = own.knownNames();
const untiered = new Map();
for (const [name, label] of stackable) {
  // "Uncut Skill Gem (Level 5)", "Waystone (Tier 3)": one item of ours, ruled by its level or tier.
  const plain = name.replace(/ \((Level|Tier) \d+\)$/, "");
  if (known.has(plain) || text.includes(`"${plain}"`) || (plain === "Waystone" && /Class(?:\s*==)?\s*"Waystones"/.test(text))) continue;
  untiered.set(label, [...(untiered.get(label) ?? []), name]);
}

console.log(`Own rules ${own.OWN_BASE_VERSION}: ${known.size} tiered names checked against ${game.size} names from GGG.`);
if (untiered.size) {
  console.log("\nIn GGG's list without a tier of ours (they show through the unknown-item rule until tiered):");
  for (const [label, names] of untiered) console.log(`  ${label}: ${names.join(", ")}`);
} else console.log("Every stackable item GGG lists has a tier.");
if (missing.size) {
  console.error(`\nNOT IN THE GAME (the game would refuse the filter): ${[...missing].join(", ")}`);
  process.exit(1);
}
console.log("\nEvery name in the rules exists in the game.");
