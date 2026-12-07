/**
 * Sample items for a filter's preview, run through the filter with the shared matcher, so the
 * preview shows exactly what the game would: currency by tier, uniques, gold and some gear.
 */
import { listOf, parse, type Block, type Node } from "@filter/parse";
import { evaluate, type Item } from "@filter/match";
import { itemTiers, tierLists, USER_HIDDEN_TIER } from "@filter/recipe";
import type { PreviewItem } from "@/components/poe2/loot-preview";

const FAMOUS = ["Mirror of Kalandra", "Divine Orb", "Exalted Orb", "Chaos Orb", "Orb of Alchemy", "Regal Orb", "Orb of Augmentation", "Orb of Transmutation", "Scroll of Wisdom"];

function firstValue(b: Block | undefined, kw: string): string | undefined {
  const l = b?.lines.find((x) => x.startsWith(kw));
  return l ? listOf(l).values[0] : undefined;
}

export function sampleItems(nodes: Node[], areaLevel = 80, max = 18): Item[] {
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
      items.push({ baseType: name, class: firstValue(b, "Class") ?? (type === "gold" ? "Gold" : "Stackable Currency"), rarity, areaLevel, itemLevel: 82, stackSize: type === "gold" ? 500 : 1 });
    }
  };
  add("currency");
  add("uniques");
  add("gold");
  add("sockets->general");
  const gear: Item[] = [
    { baseType: "Ruby Ring", class: "Rings", rarity: "Rare", areaLevel, itemLevel: 82, identified: false },
    { baseType: "Iron Ring", class: "Rings", rarity: "Magic", areaLevel, itemLevel: 75 },
    { baseType: "Rusted Spear", class: "Spears", rarity: "Normal", areaLevel, itemLevel: 70 },
  ];
  return [...items, ...gear].slice(0, max);
}

export function previewFromText(text: string, areaLevel = 80): PreviewItem[] {
  const nodes = parse(text);
  return sampleItems(nodes, areaLevel).map((it, i) => ({ key: `${i}-${it.baseType}`, text: it.baseType, look: evaluate(nodes, it).style }));
}
