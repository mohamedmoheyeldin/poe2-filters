/**
 * Preview (baseline: another site's preview, rebuilt in our own code):
 *   left:  Item Library (paste Ctrl+C items, Design item, Clear), Random Loot (area level, size,
 *          identified, Generate), Drop Tiers (currency, uniques, gold), Levelling examples,
 *          Custom rules examples
 *   right: the ground with drops in slanted piles, beams behind the labels that puff out when
 *          another label is hovered, hover cards with the deciding rule, Hold Alt for hidden items,
 *          then the options row and the background thumbnails.
 * Every label is run through the filter as it is now (shared matcher).
 */
import { blockText, listOf, type Block } from "../../filter/parse";
import { evaluate, parseCopiedItem, type Item } from "../../filter/match";
import { USER_HIDDEN_TIER, itemTiers } from "../../filter/recipe";
import { BACKGROUNDS, groundTexture } from "../../filter/ground";
import { describeLook, EFFECT_CSS } from "../../filter/look";
import { playAlert } from "../../filter/sound";
import { typeTitles, tierName } from "../../filter/summary";
import { CLASS_WEAPONS } from "../../shared/lists";
import { clear, h, modal, toast } from "../dom";
import { iconEl, labelEl } from "../label";
import { S } from "../state";
import { isCatchAll } from "../ranks";
import { explainer } from "../ui";
import { showLine } from "./output";

const LS_LIB = "poe2f.editor.items";
const LS_OPTS = "poe2f.editor.preview";

interface Opts {
  library: boolean;
  random: boolean;
  tiers: boolean;
  tierCurrency: boolean;
  tierUniques: boolean;
  tierGold: boolean;
  leveling: boolean;
  custom: boolean;
  itemLevelAsArea: boolean;
  alwaysBeams: boolean;
  soundOnHover: boolean;
  glow: boolean;
  ground: string;
  areaLevel: string; // "" = any
  size: number;
  identified: boolean;
}
const DEFAULTS: Opts = {
  library: true, random: true, tiers: true, tierCurrency: true, tierUniques: true, tierGold: true, leveling: true, custom: true,
  itemLevelAsArea: true, alwaysBeams: true, soundOnHover: false, glow: true, ground: "cave", areaLevel: "", size: 50, identified: false,
};
let o: Opts = (() => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(LS_OPTS) || "{}") };
  } catch {
    return { ...DEFAULTS };
  }
})();
const save = () => localStorage.setItem(LS_OPTS, JSON.stringify(o));

let pile: Item[] = [];
let altHeld = false;

// ---------- items ----------

function firstValue(b: Block | undefined, kw: string): string | undefined {
  const l = b?.lines.find((x) => x.startsWith(kw));
  return l ? listOf(l).values[0] : undefined;
}

const area = () => (o.areaLevel === "" ? 80 : Math.max(1, Math.min(100, Number(o.areaLevel) || 80)));

function itemFor(type: string, item: string): Item {
  const tiers = S.out.lists.get(type) ?? [];
  const b = tiers[0]?.blocks[0];
  const rarity = firstValue(b, "Rarity") || (type.startsWith("uniques") ? "Unique" : "Normal");
  return {
    baseType: item,
    class: firstValue(b, "Class") || (type.startsWith("gold") ? "Gold" : type.startsWith("uniques") ? "Rings" : "Stackable Currency"),
    rarity: (["Normal", "Magic", "Rare", "Unique"].includes(rarity) ? rarity : "Normal") as Item["rarity"],
    areaLevel: area(),
    itemLevel: Math.min(area(), 82),
    stackSize: type.startsWith("gold") ? 500 : 1,
    identified: false,
  };
}

/** One example per tier of a list (the item that is in that tier first). */
function tierExamples(type: string): Item[] {
  const tiers = S.out.lists.get(type);
  if (!tiers) return [];
  const where = itemTiers(tiers);
  const out: Item[] = [];
  for (const t of tiers) {
    if (t.tier === USER_HIDDEN_TIER || t.tier === "exhide" || isCatchAll(t)) continue;
    const first = t.items.find((i) => where.get(i) === t.tier);
    if (first) out.push(itemFor(type, first));
  }
  return out;
}

function levelingExamples(): Item[] {
  const cls = S.doc.recipe.prefs?.cls as string | undefined;
  const weapons = cls && CLASS_WEAPONS[cls] ? CLASS_WEAPONS[cls] : ["Bows", "One Hand Maces", "Wands"];
  const base: Record<string, string> = { Bows: "Crude Bow", Crossbows: "Makeshift Crossbow", Quivers: "Broadhead Quiver", Spears: "Hardwood Spear", Bucklers: "Wooden Buckler", Quarterstaves: "Wrapped Quarterstaff", Wands: "Withered Wand", Sceptres: "Rattling Sceptre", Foci: "Twig Focus", "One Hand Maces": "Wooden Club", "Two Hand Maces": "Felled Greatclub", Shields: "Splintered Tower Shield", Talismans: "Wooden Talisman", Staves: "Ashen Staff" };
  const lvl = Math.min(area(), 20);
  const out: Item[] = [];
  for (const w of weapons.slice(0, 3)) {
    for (const rarity of ["Normal", "Magic", "Rare"] as const) out.push({ baseType: base[w] ?? w, class: w, rarity, areaLevel: lvl, itemLevel: lvl });
  }
  out.push({ baseType: "Quilted Vest", class: "Body Armours", rarity: "Magic", areaLevel: lvl, itemLevel: lvl });
  out.push({ baseType: "Life Flask", class: "Life Flasks", rarity: "Normal", areaLevel: lvl, itemLevel: lvl });
  return out;
}

function customExamples(): Item[] {
  const out: Item[] = [];
  for (const r of S.doc.recipe.rules ?? []) {
    if (!r.on) continue;
    const bt = r.conds.find((c) => c.startsWith("BaseType"));
    const cl = r.conds.find((c) => c.startsWith("Class"));
    const name = bt ? listOf(bt).values[0] : undefined;
    if (name) out.push({ baseType: name, class: (cl && listOf(cl).values[0]) || "Stackable Currency", rarity: "Normal", areaLevel: area(), itemLevel: 82, stackSize: 1 });
  }
  return out;
}

function randomPile(): Item[] {
  const all: { type: string; item: string; weight: number }[] = [];
  for (const [type, tiers] of S.out.lists) tiers.forEach((t, i) => { if (!isCatchAll(t)) t.items.forEach((item) => all.push({ type, item, weight: 1 + i * 2 })); });
  const total = all.reduce((n, x) => n + x.weight, 0);
  const out: Item[] = [];
  for (let k = 0; k < o.size && all.length; k++) {
    let r = Math.random() * total;
    const pick = all.find((x) => (r -= x.weight) <= 0) ?? all[0];
    const it = itemFor(pick.type, pick.item);
    if (o.areaLevel === "") it.areaLevel = 1 + Math.floor(Math.random() * 82);
    if (it.rarity !== "Unique" && /^(leveling|rr|ut|endgame|exotic)/.test(pick.type)) it.rarity = (["Normal", "Magic", "Rare"] as const)[Math.floor(Math.random() * 3)];
    it.identified = o.identified && it.rarity !== "Normal";
    it.stackSize = /currency/.test(pick.type) ? 1 + Math.floor(Math.random() * 3) : it.stackSize;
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

function shownItems(): Item[] {
  const out: Item[] = [];
  if (o.tiers) {
    if (o.tierCurrency) out.push(...tierExamples("currency"));
    if (o.tierUniques) out.push(...tierExamples("uniques"));
    if (o.tierGold) out.push(...tierExamples("gold").slice(0, 4));
  }
  if (o.leveling) out.push(...levelingExamples());
  if (o.custom) out.push(...customExamples());
  if (o.random) out.push(...pile);
  if (o.library) out.push(...library());
  return out.map((it) => (o.itemLevelAsArea && it.itemLevel ? { ...it, areaLevel: it.itemLevel } : it));
}

// ---------- the ground ----------

function hoverCard(it: Item, res: ReturnType<typeof evaluate>): HTMLElement {
  const b = res.decided !== null ? (S.out.nodes[res.decided] as Block) : null;
  const titles = typeTitles(S.out.nodes);
  const rule = !b ? "No rule matched: shown plainly" : `${b.action === "Hide" ? "Hidden by" : "Shown by"} ${b.type === "custom" ? "your custom rule" : b.type ? `${titles.get(b.type) ?? b.type}${b.tier ? `, ${tierName(b.tier)}` : ""}` : "a hand-written rule"}`;
  const s = res.style;
  return h("div", { class: "lp-card", attrs: { role: "tooltip" } },
    h("div", { class: "lp-card-title", text: it.name ? `${it.name} ${it.baseType}` : it.baseType }),
    h("div", { class: "lp-card-sub", text: `${it.rarity} · ${it.class}${it.stackSize && it.stackSize > 1 ? ` · stack of ${it.stackSize}` : ""} · area level ${it.areaLevel}` }),
    h("div", { class: `lp-card-rule${s.hide ? " bad" : ""}`, text: rule }),
    h("div", { class: "lp-card-look" },
      s.effect ? h("span", {}, h("i", { class: "dot", style: { background: EFFECT_CSS[s.effect.color] } }), `${s.effect.color} ${s.effect.temp ? "short beam" : "beam"}`) : h("span", { text: "No beam" }),
      s.icon ? h("span", {}, iconEl(s.icon, 12), ` ${s.icon.shape.replace(/([a-z])([A-Z])/g, "$1 $2")} icon`) : h("span", { text: "No map icon" }),
      h("span", { text: s.sound ? `Sound ${s.sound.id}` : "No sound" })),
    h("div", { class: "lp-card-hint", text: `${s.sound && !s.hide ? "Click: hear its sound · " : ""}Ctrl+click: go to the rule` }));
}

function slot(it: Item, index: number, last: number, dir: number): HTMLElement {
  const res = evaluate(S.out.nodes, it);
  const lab = labelEl(it.baseType, res.style, { beam: true, showHidden: altHeld, scale: 0.85 });
  const el = h("div", {
    class: `lp-slot${o.glow ? " lp-glow" : ""}${o.alwaysBeams || !res.style.effect?.temp ? " lp-beam-in" : " lp-beam-out"}`,
    attrs: { tabindex: "0", "aria-label": `${it.baseType}: ${describeLook(res.style)}` },
    style: { left: `${dir * (last - index) * 10 - (dir * last * 10) / 2}px` },
  }, lab, hoverCard(it, res));
  el.dataset.temp = res.style.effect?.temp ? "1" : "0";
  if (res.style.text) el.style.setProperty("--glow", `rgba(${res.style.text[0]},${res.style.text[1]},${res.style.text[2]},.55)`);
  el.addEventListener("mouseenter", () => {
    focusOn(el);
    if (o.soundOnHover && res.style.sound && !res.style.hide) playAlert(res.style.sound.id, res.style.sound.vol);
  });
  el.addEventListener("focus", () => focusOn(el));
  el.addEventListener("click", (e) => {
    if (e.ctrlKey || e.metaKey) {
      if (res.decided !== null) showLine(S.out.lineOf[res.decided]);
      return;
    }
    if (res.style.sound && !res.style.hide) playAlert(res.style.sound.id, res.style.sound.vol);
  });
  if (res.style.hide && !altHeld) el.hidden = true;
  return el;
}

/** Hovering one label: other beams puff out and their labels step back. */
function focusOn(el: HTMLElement | null) {
  const scene = el?.closest(".lp-scene") ?? document.querySelector(".lp-scene");
  scene?.querySelectorAll<HTMLElement>(".lp-slot").forEach((s) => {
    s.classList.toggle("lp-dim", !!el && s !== el);
    s.classList.toggle("lp-beam-in", el ? s === el : o.alwaysBeams || s.dataset.temp !== "1");
    s.classList.toggle("lp-beam-out", el ? s !== el : !(o.alwaysBeams || s.dataset.temp !== "1"));
  });
}

function scene(): HTMLElement {
  const items = shownItems();
  const piles: Item[][] = [];
  for (let i = 0; i < items.length; i += 6) piles.push(items.slice(i, i + 6));
  const tex = groundTexture(o.ground);
  const el = h("div", { class: "lp-scene", style: { backgroundImage: tex ? `url(${tex})` : "", backgroundColor: (BACKGROUNDS[o.ground] ?? BACKGROUNDS.cave).base } },
    h("div", { class: "lp-vignette" }),
    h("span", { class: `lp-alt${altHeld ? " on" : ""}`, text: altHeld ? "Showing hidden" : "Hold Alt" }),
    items.length
      ? h("div", { class: "lp-piles" }, ...piles.map((p, i) => h("div", { class: `lp-pile${i % 2 ? " low" : ""}` }, ...p.map((it, k) => slot(it, k, p.length - 1, i % 2 ? -1 : 1)))))
      : h("p", { class: "lp-empty", text: "Nothing to show: turn on Drop Tiers, Random Loot or your Item Library on the left." }));
  el.addEventListener("mouseleave", () => focusOn(null));
  return el;
}

// ---------- design an item ----------

function designItem(root: HTMLElement): void {
  let it: Item = { baseType: "Divine Orb", class: "Stackable Currency", rarity: "Normal", areaLevel: area(), itemLevel: 82, stackSize: 1 };
  const out = h("div", {});
  const show = () => {
    const res = evaluate(S.out.nodes, it);
    const b = res.decided !== null ? (S.out.nodes[res.decided] as Block) : null;
    clear(out,
      h("div", { class: "ground mini", style: { backgroundImage: `url(${groundTexture(o.ground)})` } }, labelEl(it.baseType, res.style, { beam: true, showHidden: true })),
      h("p", { class: res.style.hide ? "bad" : "ok", text: res.style.hide ? "Hidden by this filter" : "Shown by this filter" }),
      b ? h("pre", { class: "rule-src", text: blockText(b) }) : h("p", { class: "muted", text: "No rule matched: the game shows it plainly." }));
  };
  const field = (label: string, input: HTMLElement) => h("label", { class: "field" }, h("span", { text: label }), input);
  const num = (k: keyof Item, max = 100) => h("input", { type: "number", min: "0", max: String(max), value: it[k] === undefined ? "" : String(it[k]), oninput: (e: Event) => { const v = (e.target as HTMLInputElement).value; it = { ...it, [k]: v === "" ? undefined : Number(v) }; show(); } });
  const bool = (k: keyof Item, label: string) => h("label", { class: "chk" }, h("input", { type: "checkbox", checked: !!it[k], onchange: (e: Event) => { it = { ...it, [k]: (e.target as HTMLInputElement).checked }; show(); } }), h("span", { text: label }));
  const body = h("div", {},
    h("datalist", { id: "dl-design-bases" }, ...[...allBases()].sort().map((b) => h("option", { value: b }))),
    h("div", { class: "fields" },
      field("Base type", h("input", { value: it.baseType, attrs: { list: "dl-design-bases" }, oninput: (e: Event) => { it = { ...it, baseType: (e.target as HTMLInputElement).value }; show(); } })),
      field("Item class", h("input", { value: it.class, oninput: (e: Event) => { it = { ...it, class: (e.target as HTMLInputElement).value }; show(); } })),
      field("Rarity", h("select", { onchange: (e: Event) => { it = { ...it, rarity: (e.target as HTMLSelectElement).value as Item["rarity"] }; show(); } }, ...["Normal", "Magic", "Rare", "Unique"].map((r) => h("option", { value: r, text: r })))),
      field("Area level", num("areaLevel")), field("Item level", num("itemLevel")), field("Stack size", num("stackSize", 5000)),
      field("Quality", num("quality", 30)), field("Sockets", num("sockets", 6)), field("Waystone tier", num("waystoneTier", 20)),
      h("div", { class: "field" }, bool("corrupted", "Corrupted"), bool("identified", "Identified"), bool("mirrored", "Mirrored"))),
    out);
  show();
  const m = modal("Design an item", body, [h("button", { class: "primary", text: "Add to my Item Library", onclick: () => { saveLibrary([...library(), it]); m.close(); toast("Added to your Item Library"); renderPreview(root); } })]);
}

// ---------- page ----------

function check(label: string, key: keyof Opts, root: HTMLElement, help?: string): HTMLElement {
  return h("label", { class: "chk sb-check", title: help },
    h("input", { type: "checkbox", checked: !!o[key], onchange: (e: Event) => { (o[key] as boolean) = (e.target as HTMLInputElement).checked; save(); renderPreview(root); } }),
    h("span", { text: label }), help ? h("span", { class: "q", text: "(?)" }) : null);
}

export function renderPreview(root: HTMLElement): void {
  const lib = library();
  const side = h("aside", { class: "pv-side" },
    h("section", { class: "sb" },
      check("Item Library", "library", root, "Items you pasted from the game or designed"),
      explainer("pv-library", "Item Library", "Hover over any item in game, press Ctrl+C, then Ctrl+V anywhere here to add it to your Item Library. Or design your own item."),
      h("button", { class: "sb-btn", text: "Design item", onclick: () => designItem(root) }),
      h("button", { class: "sb-btn", text: `Clear Item Library${lib.length ? ` (${lib.length})` : ""}`, disabled: !lib.length, onclick: () => { saveLibrary([]); renderPreview(root); } })),
    h("section", { class: "sb" },
      check("Random Loot", "random", root, "A random pile of drops, to see what shows and what hides"),
      h("div", { class: "sb-row" }, h("span", { text: "Area level" }), h("input", { placeholder: "Any", value: o.areaLevel, onchange: (e: Event) => { o.areaLevel = (e.target as HTMLInputElement).value.replace(/\D/g, "").slice(0, 3); save(); } })),
      h("div", { class: "sb-row" }, h("span", { text: "Size" }), h("input", { type: "number", min: "1", max: "120", value: String(o.size), onchange: (e: Event) => { o.size = Math.max(1, Math.min(120, Number((e.target as HTMLInputElement).value) || 50)); save(); } })),
      check("Include identified", "identified", root),
      h("button", { class: "sb-btn strong", text: "Generate loot pile", onclick: () => { pile = randomPile(); o.random = true; save(); renderPreview(root); } })),
    h("section", { class: "sb" },
      check("Drop Tiers", "tiers", root),
      check("Currency drop tiers", "tierCurrency", root), check("Unique drop tiers", "tierUniques", root), check("Gold", "tierGold", root)),
    h("section", { class: "sb" }, check("Levelling examples", "leveling", root, "Weapons for your class (Presets) while levelling")),
    h("section", { class: "sb" }, check("Custom rules", "custom", root, "One example per custom rule of yours")));

  const thumbs = h("div", { class: "pv-grounds" }, ...Object.entries(BACKGROUNDS).map(([k, g]) =>
    h("button", { class: `pv-ground${k === o.ground ? " on" : ""}`, onclick: () => { o.ground = k; save(); renderPreview(root); } },
      h("span", { class: "pv-ground-img", style: { backgroundImage: `url(${groundTexture(k)})` } }), h("span", { text: g.name }))));

  const options = h("div", { class: "pv-options" },
    check("Use item level as area level", "itemLevelAsArea", root),
    check("Always show beams", "alwaysBeams", root),
    check("Alert sounds on hover", "soundOnHover", root, "Approximate chimes: the game's own sounds can't be shipped"),
    check("Label glow on hover", "glow", root));

  clear(root, h("div", { class: "pv" }, side, h("div", { class: "pv-main" }, scene(), options, thumbs)));
}

// Hold Alt anywhere: show hidden items (like in game).
let altBound = false;
function bindAlt() {
  if (altBound) return;
  altBound = true;
  const set = (v: boolean) => {
    if (altHeld === v || !document.querySelector(".lp-scene")) return;
    altHeld = v;
    const root = document.querySelector<HTMLElement>("#view");
    if (root && location.hash.startsWith("#preview")) renderPreview(root);
  };
  window.addEventListener("keydown", (e) => { if (e.key === "Alt") { e.preventDefault(); set(true); } });
  window.addEventListener("keyup", (e) => { if (e.key === "Alt") set(false); });
  window.addEventListener("blur", () => set(false));
}
bindAlt();

/** Ctrl+V anywhere with an item copied in game: add it to the Item Library. */
export function testPasted(text: string): boolean {
  const it = parseCopiedItem(text, allBases(), area());
  if (!it) return false;
  saveLibrary([...library(), it]);
  o.library = true;
  save();
  return true;
}

