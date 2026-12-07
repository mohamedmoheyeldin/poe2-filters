/**
 * Preview: items on the ground, drawn by the filter as it is now. Item tester: paste an item
 * copied in game (Ctrl+C) or describe one, and see exactly which rule shows or hides it.
 */
import { listOf, headerOf, type Block } from "../../filter/parse";
import { evaluate, parseCopiedItem, type Item } from "../../filter/match";
import { USER_HIDDEN_TIER, itemTiers } from "../../filter/recipe";
import { clear, h, toast } from "../dom";
import { labelEl } from "../label";
import { niceTier, niceType, S } from "../state";
import { isCatchAll } from "../ranks";

const GROUNDS: Record<string, [string, string, string]> = {
  Woods: ["#1d2216", "#2c321f", "#12150d"],
  Desert: ["#5a4630", "#7a6143", "#3b2d1e"],
  Caves: ["#1b1d22", "#2a2d35", "#0e0f12"],
  Jungle: ["#173020", "#24452d", "#0d1c12"],
  Crypt: ["#221a1a", "#352626", "#130d0d"],
};
const CATS: Record<string, RegExp> = {
  Currency: /^currency/,
  Uniques: /^uniques/,
  "Gems & runes": /^(gems|sockets|jewels|relics)/,
  "Maps & fragments": /^(fragments|maplike|miscmap|waystones)/,
  Gold: /^(gold|verisium)/,
};
const LS_LIB = "poe2f.editor.items";

let ground = "Woods";
let areaLevel = 80;
let showHidden = false;
let cats = new Set(["Currency", "Uniques", "Gold"]);
let tested: Item | null = null;
let pile: Item[] = [];
let pileSize = 15;
let pileIdentified = false;
let alwaysBeams = true;
let glow = true;
let pasteText = "";
const textures = new Map<string, string>();

/** A dirt texture, made once per ground in a canvas (no game art). */
function texture(name: string): string {
  if (textures.has(name)) return textures.get(name)!;
  const [mid, light, dark] = GROUNDS[name];
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = mid;
  g.fillRect(0, 0, 256, 256);
  let seed = name.length * 977;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rnd() > 0.5 ? light : dark;
    g.globalAlpha = 0.08 + rnd() * 0.25;
    const r = 1 + rnd() * 5;
    g.beginPath();
    g.arc(rnd() * 256, rnd() * 256, r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 0.35;
  g.strokeStyle = dark;
  for (let i = 0; i < 40; i++) {
    g.beginPath();
    const x = rnd() * 256, y = rnd() * 256;
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 60, y + (rnd() - 0.5) * 60);
    g.stroke();
  }
  const url = c.toDataURL();
  textures.set(name, url);
  return url;
}

function firstValue(b: Block, kw: string): string | undefined {
  const l = b.lines.find((x) => x.startsWith(kw));
  return l ? listOf(l).values[0] : undefined;
}

function itemFor(type: string, item: string): Item {
  const tiers = S.out.lists.get(type) ?? [];
  const b = tiers[0]?.blocks[0];
  const rarity = (b && firstValue(b, "Rarity")) || (type.startsWith("uniques") ? "Unique" : "Normal");
  return {
    baseType: item,
    class: (b && firstValue(b, "Class")) || (type.startsWith("gold") ? "Gold" : type.startsWith("uniques") ? "Rings" : "Stackable Currency"),
    rarity: (["Normal", "Magic", "Rare", "Unique"].includes(rarity) ? rarity : "Normal") as Item["rarity"],
    areaLevel,
    itemLevel: Math.min(areaLevel, 82),
    stackSize: 1,
    identified: false,
  };
}

function samples(): Item[] {
  const out: Item[] = [];
  for (const [type, tiers] of S.out.lists) {
    const cat = Object.entries(CATS).find(([name, re]) => cats.has(name) && re.test(type));
    if (!cat) continue;
    const where = itemTiers(tiers);
    for (const t of tiers) {
      if (t.tier === USER_HIDDEN_TIER || t.tier === "exhide" || isCatchAll(t)) continue;
      const first = t.items.find((i) => where.get(i) === t.tier);
      if (first) out.push(itemFor(type, first));
    }
  }
  return out.slice(0, 80);
}

/** A random pile of drops from everything the filter tiers (more low tiers than high ones). */
function randomPile(): Item[] {
  const all: { type: string; item: string; weight: number }[] = [];
  for (const [type, tiers] of S.out.lists) {
    tiers.forEach((t, i) => { if (!isCatchAll(t)) t.items.forEach((item) => all.push({ type, item, weight: 1 + i * 2 })); });
  }
  const total = all.reduce((n, x) => n + x.weight, 0);
  const out: Item[] = [];
  for (let k = 0; k < pileSize && all.length; k++) {
    let r = Math.random() * total;
    const pick = all.find((x) => (r -= x.weight) <= 0) ?? all[0];
    const it = itemFor(pick.type, pick.item);
    if (it.rarity !== "Unique" && /^(leveling|rr|ut|endgame|exotic)/.test(pick.type)) it.rarity = (["Normal", "Magic", "Rare"] as const)[Math.floor(Math.random() * 3)];
    it.identified = pileIdentified && it.rarity !== "Normal";
    it.stackSize = /currency/.test(pick.type) ? 1 + Math.floor(Math.random() * 3) : 1;
    out.push(it);
  }
  return out;
}

function library(): Item[] {
  try {
    return JSON.parse(localStorage.getItem(LS_LIB) || "[]");
  } catch {
    return [];
  }
}
function saveLibrary(list: Item[]) {
  localStorage.setItem(LS_LIB, JSON.stringify(list.slice(-60)));
}

function allBases(): Set<string> {
  const s = new Set<string>();
  for (const tiers of S.out.lists.values()) for (const t of tiers) t.items.forEach((i) => s.add(i));
  return s;
}

function verdict(item: Item, root: HTMLElement): HTMLElement {
  const res = evaluate(S.out.nodes, { ...item, areaLevel });
  const b = res.decided !== null ? (S.out.nodes[res.decided] as Block) : null;
  const line = res.decided !== null ? S.out.lineOf[res.decided] : null;
  const g = b?.type ? S.groups.find((x) => x.type === b.type) : null;
  return h("div", { class: "verdict" },
    h("div", { class: "ground mini", style: { backgroundImage: `url(${texture(ground)})` } }, labelEl(item.name ? `${item.name} ${item.baseType}` : item.baseType, res.style, { beam: true, showHidden: true })),
    h("p", { class: res.style.hide ? "bad" : "ok" },
      h("b", { text: res.style.hide ? "Hidden" : "Shown" }),
      b ? ` by the rule on line ${line}` : " (no rule matched: the game shows it plainly)"),
    b ? h("pre", { class: "rule-src", text: [headerOf(b), ...b.lines.map((l) => `\t${l}`)].join("\n") }) : null,
    res.continued.length ? h("p", { class: "muted small", text: `Also styled by ${res.continued.length} earlier rule(s) with Continue (lines ${res.continued.map((i) => S.out.lineOf[i]).join(", ")}).` }) : null,
    h("div", { class: "row" },
      b && b.type && b.type !== "custom" ? h("a", { class: "btn", href: `#looks/${encodeURIComponent(b.type)}`, text: `Change its look (${g ? niceType(g) : b.type}, ${niceTier(b.tier ?? "")})` }) : null,
      b?.type && S.out.lists.has(b.type) ? h("a", { class: "btn", href: `#tiers/${encodeURIComponent(b.type)}`, text: "Move it to another tier" }) : null,
      line ? h("a", { class: "btn", href: `#output/${line}`, text: "See it in the filter" }) : null,
      h("button", { text: "Add to my items", onclick: () => { saveLibrary([...library(), item]); toast("Added to your items on the ground"); renderPreview(root); } })),
  );
}

export function renderPreview(root: HTMLElement): void {
  const items = [...samples(), ...library(), ...pile];
  const floor = h("div", { class: `ground big${glow ? " glow" : ""}`, style: { backgroundImage: `url(${texture(ground)})` } },
    ...items.map((it) => {
      const res = evaluate(S.out.nodes, { ...it, areaLevel });
      return labelEl(it.baseType, res.style, {
        beam: alwaysBeams || !res.style.effect?.temp, showHidden, title: res.style.hide ? "Hidden by the filter" : "Click to test this item",
        onClick: () => { tested = it; renderPreview(root); document.getElementById("tester")?.scrollIntoView({ behavior: "smooth" }); },
      });
    }));

  const field = (label: string, input: HTMLElement) => h("label", { class: "field" }, h("span", { text: label }), input);
  const t = tested ?? { baseType: "Divine Orb", class: "Stackable Currency", rarity: "Normal", areaLevel, stackSize: 1 } as Item;
  const num = (k: keyof Item, max = 100) => h("input", { type: "number", min: "0", max: String(max), value: t[k] === undefined ? "" : String(t[k]), onchange: (e: Event) => { tested = { ...t, [k]: (e.target as HTMLInputElement).value === "" ? undefined : Number((e.target as HTMLInputElement).value) }; renderPreview(root); } });
  const bool = (k: keyof Item, label: string) => h("label", { class: "tiny" }, h("input", { type: "checkbox", checked: !!t[k], onchange: (e: Event) => { tested = { ...t, [k]: (e.target as HTMLInputElement).checked }; renderPreview(root); } }), label);

  const tester = h("section", { class: "panel tester", id: "tester" },
    h("h2", { text: "Item tester" }),
    h("p", { class: "explain", text: "Why is an item hidden, or why does it look like that? In game, hover the item and press Ctrl+C, then paste it here. Or describe the item below." }),
    h("textarea", {
      rows: 4, placeholder: "Paste an item copied in game (Ctrl+C)…", value: pasteText,
      oninput: (e: Event) => {
        pasteText = (e.target as HTMLTextAreaElement).value;
        const it = parseCopiedItem(pasteText, allBases(), areaLevel);
        if (it) { tested = it; renderPreview(root); }
      },
    }),
    h("datalist", { id: "dl-test-bases" }, ...[...allBases()].sort().map((b) => h("option", { value: b }))),
    h("div", { class: "fields" },
      field("Base type", h("input", { value: t.baseType, attrs: { list: "dl-test-bases" }, onchange: (e: Event) => { tested = { ...t, baseType: (e.target as HTMLInputElement).value }; renderPreview(root); } })),
      field("Item class", h("input", { value: t.class, onchange: (e: Event) => { tested = { ...t, class: (e.target as HTMLInputElement).value }; renderPreview(root); } })),
      field("Rarity", h("select", { onchange: (e: Event) => { tested = { ...t, rarity: (e.target as HTMLSelectElement).value as Item["rarity"] }; renderPreview(root); } },
        ...["Normal", "Magic", "Rare", "Unique"].map((r) => h("option", { value: r, text: r, selected: r === t.rarity })))),
      field("Item level", num("itemLevel")),
      field("Stack size", num("stackSize", 5000)),
      field("Quality", num("quality", 30)),
      field("Sockets", num("sockets", 6)),
      field("Waystone tier", num("waystoneTier", 20)),
      h("div", { class: "field" }, bool("corrupted", "Corrupted"), bool("identified", "Identified"), bool("mirrored", "Mirrored"))),
    verdict(t, root));

  const lib = library();
  clear(root, h("div", { class: "preview" },
    h("div", { class: "preview-bar" },
      h("label", { class: "field inline" }, h("span", { text: "Area level" }),
        h("input", { type: "number", min: "1", max: "100", value: String(areaLevel), onchange: (e: Event) => { areaLevel = Math.max(1, Math.min(100, Number((e.target as HTMLInputElement).value) || 1)); renderPreview(root); } })),
      h("div", { class: "chips" }, ...Object.keys(CATS).map((c) =>
        h("label", { class: `chip${cats.has(c) ? " on" : ""}` }, h("input", { type: "checkbox", checked: cats.has(c), onchange: () => { cats.has(c) ? cats.delete(c) : cats.add(c); cats = new Set(cats); renderPreview(root); } }), c))),
      h("label", { class: "tiny" }, h("input", { type: "checkbox", checked: showHidden, onchange: (e: Event) => { showHidden = (e.target as HTMLInputElement).checked; renderPreview(root); } }), "Show hidden items (like holding Alt)"),
      h("div", { class: "grounds" }, ...Object.keys(GROUNDS).map((gname) =>
        h("button", { class: `ground-pick${gname === ground ? " on" : ""}`, title: gname, style: { backgroundImage: `url(${texture(gname)})` }, onclick: () => { ground = gname; renderPreview(root); } }, h("span", { text: gname }))))),
    floor,
    h("div", { class: "chk-row" },
      h("label", { class: "chk" }, h("input", { type: "checkbox", checked: alwaysBeams, onchange: (e: Event) => { alwaysBeams = (e.target as HTMLInputElement).checked; renderPreview(root); } }), h("span", { text: "Always show beams" })),
      h("label", { class: "chk" }, h("input", { type: "checkbox", checked: glow, onchange: (e: Event) => { glow = (e.target as HTMLInputElement).checked; renderPreview(root); } }), h("span", { text: "Label glow on hover" }))),
    h("section", { class: "panel" },
      h("h3", { text: "Random loot" }),
      h("p", { class: "muted", text: "Drop a random pile of items to see how your filter handles a real map." }),
      h("div", { class: "row" },
        h("label", { class: "field inline" }, h("span", { text: "Size" }), h("input", { type: "number", min: "1", max: "60", value: String(pileSize), onchange: (e: Event) => { pileSize = Math.max(1, Math.min(60, Number((e.target as HTMLInputElement).value) || 10)); } })),
        h("label", { class: "chk" }, h("input", { type: "checkbox", checked: pileIdentified, onchange: (e: Event) => { pileIdentified = (e.target as HTMLInputElement).checked; } }), h("span", { text: "Include identified" })),
        h("button", { class: "primary", text: "Generate loot pile", onclick: () => { pile = randomPile(); renderPreview(root); } }),
        pile.length ? h("button", { text: "Clear pile", onclick: () => { pile = []; renderPreview(root); } }) : null)),
    lib.length ? h("p", { class: "muted small" }, `${lib.length} of your own items are on the ground. `, h("button", { class: "link", text: "Clear my items", onclick: () => { saveLibrary([]); renderPreview(root); } })) : null,
    tester));
}

/** Ctrl+V anywhere with an item copied in game: test it on the Preview tab. */
export function testPasted(text: string): boolean {
  const it = parseCopiedItem(text, allBases(), areaLevel);
  if (!it) return false;
  tested = it;
  pasteText = text;
  return true;
}
