/**
 * Preview (baseline: another site's preview, rebuilt in our own code):
 *   left:  Item Library (paste Ctrl+C items, Design item, Clear), Random Loot (area level, size,
 *          identified, Generate), Drop Tiers (currency, uniques, gold), Leveling examples,
 *          Custom rules examples
 *   right: the ground with drops in slanted piles, beams behind the labels that puff out when
 *          another label is hovered, hover cards with the deciding rule, Hold Alt for hidden items,
 *          then the options row and the background thumbnails.
 * Every label is run through the filter as it is now (shared matcher).
 */
import { blockText, listOf, type Block } from "../../filter/parse";
import { evaluate, parseCopiedItem, type Item } from "../../filter/match";
import { USER_HIDDEN_TIER, itemTiers } from "../../filter/recipe";
import { groundTile } from "../../filter/ground-tex";
import { rollLoot } from "../../filter/loot";
import { playDrop } from "../../filter/sound";
import { ruleWords } from "../hovercard";
import { CLASS_WEAPONS } from "../../shared/lists";
import { clear, h, modal, toast } from "../dom";
import { labelEl } from "../label";
import { niceTier, niceType, resetStyle, S, setStyle } from "../state";
import { readStyle } from "../../filter/style";
import { styleControls } from "./looks";
import { isCatchAll } from "../ranks";
import { explainer, sectionTitle } from "../ui";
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
  ground: string;
  areaLevel: string; // "" = any
  size: number;
  identified: boolean;
}
const DEFAULTS: Opts = {
  library: true, random: true, tiers: true, tierCurrency: true, tierUniques: true, tierGold: true, leveling: true, custom: true,
  itemLevelAsArea: true, alwaysBeams: true, soundOnHover: false, ground: "cave", areaLevel: "", size: 50, identified: false,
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

/*
 * The scene is the website's own preview (one component everywhere), shown in a frame from
 * /embed/preview. This page picks the items and runs them through the filter; the frame draws
 * them. Ctrl+click in the frame comes back here to open the rule in Filter Output.
 */
/** One frame of /embed/preview. The editor has two: the Preview tab and the Filter style step. */
class Embed {
  frame: HTMLIFrameElement | null = null;
  ready = false;
  pending: unknown = null;
  ruleOf = new Map<string, number>();
  constructor(readonly cls: string) {}
  get heightKey(): string { return `poe2f.editor.frameH.${this.cls.replace(/\s+/g, ".")}`; }
  post(msg: unknown) {
    if (this.frame?.isConnected && this.ready && this.frame.contentWindow) this.frame.contentWindow.postMessage(msg, location.origin);
    else this.pending = msg;
  }
  /** The frame (made once, kept while it's on the page) showing these items. */
  show(items: Item[], empty: string, alt = altHeld): HTMLIFrameElement {
    if (!this.frame?.isConnected) {
      this.frame = h("iframe", { class: this.cls, attrs: { src: "/embed/preview", title: "Loot preview" } }) as HTMLIFrameElement;
      // Start at the height it had last time (the frame reports its height once drawn), so the page
      // doesn't jump when the preview loads.
      const last = Number(localStorage.getItem(this.heightKey));
      if (last > 0) this.frame.style.height = `${last}px`;
      this.ready = false;
    }
    this.post({ type: "poe2f-preview", items: this.items(items), alt, empty });
    return this.frame;
  }
  private items(list: Item[]) {
    this.ruleOf = new Map();
    return list.map((it, i) => {
      const res = evaluate(S.out.nodes, it);
      const key = `${i}-${it.baseType}`;
      if (res.decided !== null) this.ruleOf.set(key, res.decided);
      const b = res.decided !== null ? (S.out.nodes[res.decided] as Block) : null;
      return {
        key,
        text: it.class === "Gold" ? `${it.stackSize ?? 1} Gold` : it.baseType,
        look: res.style,
        rarity: rarityOf(it),
        info: { subtitle: `${it.rarity} · ${it.class}${it.stackSize && it.stackSize > 1 ? ` · stack of ${it.stackSize}` : ""} · area level ${it.areaLevel}`, rule: ruleWords(b) },
      };
    });
  }
}
const mainEmbed = new Embed("pv-frame");
const lookEmbed = new Embed("pv-frame look-frame");
const EMBEDS = [mainEmbed, lookEmbed];

window.addEventListener("message", (e) => {
  if (e.origin !== location.origin) return;
  const em = EMBEDS.find((x) => x.frame && e.source === x.frame.contentWindow);
  if (!em || !em.frame) return;
  const d = e.data as { type?: string; height?: number; key?: string };
  if (d.type === "poe2f-ready") {
    em.ready = true;
    if (em.pending) { const m = em.pending; em.pending = null; em.post(m); }
  } else if (d.type === "poe2f-height" && d.height) {
    const px = Math.min(2000, d.height);
    em.frame.style.height = `${px}px`;
    try { localStorage.setItem(em.heightKey, String(px)); } catch { /* private mode */ }
  }
  else if (d.type === "poe2f-rule" && d.key) {
    const i = em.ruleOf.get(d.key);
    if (i !== undefined) showLine(S.out.lineOf[i]);
  } else if (d.type === "poe2f-pick" && d.key) {
    editPicked(em, d.key);
  }
});

const rarityOf = (it: Item) => (/Currency/.test(it.class) ? "Currency" : /Gem/.test(it.class) ? "Gem" : it.rarity);

function scene(): HTMLElement {
  return mainEmbed.show(shownItems(), "Nothing to show: turn on Drop Tiers, Random Loot or your Item Library on the left.");
}

/*
 * The live preview beside the editor's controls: random loot rolled the same way as the site's
 * previews (shared rollLoot, scenario "random"), for the area level of the chosen game stage. The seed
 * only changes on "Random loot", so every change you make is shown on the same pile.
 */
let liveSeed = 1 + Math.floor(Math.random() * 1e6);
const STAGE_AREA = [12, 55, 70, 79, 82, 83];
const LEVEL_AREA = [8, 12, 55, 70, 79, 82, 83];
function liveArea(): number {
  const r = S.doc.recipe;
  const st = r.prefs?.stage;
  return typeof st === "number" && STAGE_AREA[st] ? STAGE_AREA[st] : LEVEL_AREA[r.base.level] ?? 80;
}
export function lookScene(reroll = false): HTMLElement {
  if (reroll) liveSeed = 1 + Math.floor(Math.random() * 1e9);
  const items = rollLoot(S.out.nodes, { seed: liveSeed, areaLevel: liveArea(), scenario: "random" });
  // Random loot: hear what this pile would sound like in game (nothing when the filter has sounds off).
  if (reroll) playDrop(items.map((it) => evaluate(S.out.nodes, it).style));
  return lookEmbed.show(items, "Nothing drops here with this filter. Try Random loot.");
}

// ---------- click a drop: edit the rule that shows it ----------

function editPicked(em: Embed, key: string): void {
  const i = em.ruleOf.get(key);
  const name = key.replace(/^\d+-/, "");
  if (i === undefined) {
    toast(`No rule matches ${name}: the game shows it plainly. Add a custom rule to style it.`);
    return;
  }
  const b = S.out.nodes[i] as Block;
  const tagged = !!(b.type && b.tier && b.type !== "custom");
  const styleKey = tagged ? `${b.type}|${b.tier}` : null;
  const body = h("div", { class: "pick-edit" });
  const draw = () => {
    const cur = S.out.nodes[i] as Block;
    const st = readStyle(cur);
    const g = S.groups.find((x) => x.type === b.type);
    clear(body,
      h("div", { class: "ground mini", style: { backgroundImage: `url(${groundTile(o.ground)})` } }, labelEl(name, { ...st, hide: false }, { beam: true })),
      h("p", { class: "muted", text: tagged ? `Rule: ${g ? niceType(g) : b.type} · ${niceTier(b.tier!)}. Changing it changes every item this rule shows.` : "This rule has no tier tag (it's one of your custom rules or a special rule), so edit it on the Custom Rules tab or in the Filter Output." }),
      styleKey
        ? h("div", {},
            h("label", { class: "chk" }, h("input", { type: "checkbox", checked: cur.action !== "Hide", onchange: (e: Event) => { setStyle(styleKey, { hide: !(e.target as HTMLInputElement).checked }); draw(); } }), h("span", { text: "Show items this rule matches" })),
            styleControls(st, (p) => { setStyle(styleKey, p); draw(); }),
            S.doc.recipe.styles?.[styleKey] ? h("button", { class: "link", text: "Back to the look's own", onclick: () => { resetStyle(styleKey); draw(); } }) : null)
        : null);
  };
  draw();
  modal(`Edit the rule for ${name}`, body, [h("button", { text: "Show in Filter Output", onclick: () => showLine(S.out.lineOf[i]) })]);
}

// ---------- design an item ----------

function designItem(root: HTMLElement): void {
  let it: Item = { baseType: "Divine Orb", class: "Stackable Currency", rarity: "Normal", areaLevel: area(), itemLevel: 82, stackSize: 1 };
  const out = h("div", {});
  const show = () => {
    const res = evaluate(S.out.nodes, it);
    const b = res.decided !== null ? (S.out.nodes[res.decided] as Block) : null;
    clear(out,
      h("div", { class: "ground mini", style: { backgroundImage: `url(${groundTile(o.ground)})` } }, labelEl(it.baseType, res.style, { beam: true, showHidden: true })),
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
    h("section", { class: "sb" }, check("Leveling examples", "leveling", root, "Weapons for your class (Setup) while leveling")),
    h("section", { class: "sb" }, check("Custom rules", "custom", root, "One example per custom rule of yours")));

  const options = h("div", { class: "pv-options" },
    check("Use item level as area level", "itemLevelAsArea", root),
    h("span", { class: "muted small", text: "Scene, beams, minimap and sounds: options under the scene. Ctrl+click a label to open its rule." }));

  if (mainEmbed.frame?.isConnected && root.contains(mainEmbed.frame)) {
    root.querySelector(".pv-side")?.replaceWith(side);
    root.querySelector(".pv-options")?.replaceWith(options);
    scene();
    return;
  }
  clear(root,
    sectionTitle("This is how your loot will look", "Loot through your filter, like in game. Hover a label to see which rule shows it, click to hear its alert, hold Alt to see what the filter hides."),
    explainer("pv-library", "Item Library", "Hover over any item in game, press Ctrl+C, then Ctrl+V anywhere here to add it to your Item Library. Or design your own item."),
    h("div", { class: "pv" }, side, h("div", { class: "pv-main" }, options, scene())));
}

// Hold Alt anywhere: show hidden items (like in game).
let altBound = false;
function bindAlt() {
  if (altBound) return;
  altBound = true;
  const set = (v: boolean) => {
    if (altHeld === v || !document.querySelector(".pv-frame")) return;
    altHeld = v;
    if (lookEmbed.frame?.isConnected) lookEmbed.show(rollLoot(S.out.nodes, { seed: liveSeed, areaLevel: liveArea(), scenario: "random" }), "", v);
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

