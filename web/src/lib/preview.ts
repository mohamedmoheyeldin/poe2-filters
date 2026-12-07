/**
 * Sample items for a filter's preview, run through the filter with the shared matcher, so the
 * preview shows exactly what the game would: currency by tier, uniques, gold and some gear.
 */
import { blockText, listOf, parse, type Block, type Node } from "@filter/parse";
import { tierName, typeTitles } from "@filter/summary";
import { evaluate, type Item } from "@filter/match";
import { itemTiers, tierLists, USER_HIDDEN_TIER } from "@filter/recipe";
import type { PreviewItem, Rarity } from "@/components/poe2/loot-preview";
import { rollLoot, type Scenario } from "@filter/loot";

/** Which loot to show: every tier of the filter once ("showcase"), or a random drop. */
export interface Drop { scenario: Scenario | "showcase"; seed: number }

const FAMOUS = ["Mirror of Kalandra", "Divine Orb", "Exalted Orb", "Chaos Orb", "Orb of Alchemy", "Regal Orb", "Orb of Augmentation", "Orb of Transmutation", "Scroll of Wisdom"];

function firstValue(b: Block | undefined, kw: string): string | undefined {
  const l = b?.lines.find((x) => x.startsWith(kw));
  return l ? listOf(l).values[0] : undefined;
}

export function sampleItems(nodes: Node[], areaLevel = 80, max = 40): Item[] {
  const lists = tierLists(nodes);
  const items: Item[] = [];
  const add = (type: string, pick?: (t: string[]) => string | undefined) => {
    const tiers = lists.get(type);
    if (!tiers) return;
    const where = itemTiers(tiers);
    for (const t of tiers) {
      if (t.tier === USER_HIDDEN_TIER || t.tier === "exhide" || t.tier === "restex") continue;
      const own = t.items.filter((i) => where.get(i) === t.tier);
      const name = (pick ?? ((xs) => FAMOUS.find((f) => xs.includes(f)) ?? xs[0]))(own);
      if (!name) continue;
      const b = t.blocks[0];
      const rarity = (firstValue(b, "Rarity") as Item["rarity"]) ?? (type === "uniques" ? "Unique" : "Normal");
      const classes = b?.lines.find((x) => x.startsWith("Class"));
      const cls = classes ? listOf(classes).values : [];
      items.push({ baseType: name, class: (cls.includes("Stackable Currency") ? "Stackable Currency" : cls[0]) ?? (type === "gold" ? "Gold" : "Stackable Currency"), rarity, areaLevel, itemLevel: 82, stackSize: type === "gold" ? 500 : 1 });
    }
  };
  add("currency");
  add("uniques");
  add("gold");
  add("sockets->general");
  // A typical fight's worth of gear: some good, mostly junk the filter should hide.
  const g = (baseType: string, cls: string, rarity: Item["rarity"], itemLevel = 80, extra: Partial<Item> = {}): Item => ({ baseType, class: cls, rarity, areaLevel, itemLevel, ...extra });
  const gear: Item[] = [
    g("Sapphire Ring", "Rings", "Rare", 82, { identified: false }),
    g("Gold Amulet", "Amulets", "Rare", 81, { identified: false }),
    g("Heavy Belt", "Belts", "Rare", 79, { identified: false }),
    g("Prismatic Ring", "Rings", "Magic", 78),
    g("Ruby Ring", "Rings", "Magic", 74),
    g("Jade Amulet", "Amulets", "Normal", 82),
    g("Waystone (Tier 15)", "Waystones", "Normal", 80, { waystoneTier: 15 }),
    g("Waystone (Tier 11)", "Waystones", "Magic", 76, { waystoneTier: 11 }),
    g("Uncut Skill Gem", "Uncut Skill Gems", "Normal", 19, { gemLevel: 19 }),
    g("Uncut Support Gem", "Uncut Support Gems", "Normal", 4, { gemLevel: 4 }),
    g("Ultimate Life Flask", "Life Flasks", "Normal", 70),
    g("Ultimate Mana Flask", "Mana Flasks", "Magic", 70),
    g("Iron Ring", "Rings", "Normal", 60),
    g("Leather Belt", "Belts", "Magic", 66),
    g("Crude Bow", "Bows", "Normal", 40),
    g("Wooden Club", "One Hand Maces", "Magic", 45),
  ];
  return [...items, ...gear].slice(0, max);
}

/** Plain words for the rule that decided an item ("Shown by Currency, S tier"). */
export function ruleWords(nodes: Node[], index: number | null, titles = typeTitles(nodes)): string {
  if (index === null) return "No rule matched: shown plainly";
  const b = nodes[index] as Block;
  const verb = b.action === "Hide" ? "Hidden by" : "Shown by";
  if (b.type === "custom") return `${verb} your custom rule`;
  if (!b.type) return `${verb} a hand-written rule`;
  return `${verb} ${titles.get(b.type) ?? b.type}${b.tier ? `, ${tierName(b.tier)}` : ""}`;
}

export function previewFromText(text: string, areaLevel = 80, drop?: Drop): PreviewItem[] {
  const nodes = parse(text);
  const titles = typeTitles(nodes);
  const items = drop && drop.scenario !== "showcase" ? rollLoot(nodes, { seed: drop.seed, areaLevel, scenario: drop.scenario }) : sampleItems(nodes, areaLevel);
  return items.map((it, i) => {
    const res = evaluate(nodes, it);
    const rarity: Rarity = /Currency/.test(it.class) ? "Currency" : /Gem/.test(it.class) ? "Gem" : (it.rarity as Rarity);
    return {
      key: `${i}-${it.baseType}`,
      text: it.class === "Gold" ? `${(it.stackSize ?? 1).toLocaleString("en")} Gold` : it.stackSize && it.stackSize > 1 ? `${it.stackSize}x ${it.baseType}` : it.baseType,
      rarity,
      look: res.style,
      info: { subtitle: `${it.rarity} · ${it.class}${it.stackSize && it.stackSize > 1 ? ` · stack of ${it.stackSize}` : ""}`, rule: ruleWords(nodes, res.decided, titles) },
      ruleText: res.decided !== null ? blockText(nodes[res.decided] as Block) : undefined,
    };
  });
}
