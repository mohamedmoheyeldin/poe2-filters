/**
 * Random loot for previews: real PoE2 items, taken from the filter's own tier lists (currency,
 * runes, soul cores, omens, essences, splinters, fragments, uniques, jewels, gems...) and the base's
 * gear bases, rolled like the game would drop them for a stage and a kind of fight. Better tiers are
 * rarer; a boss or a juiced map tilts the odds up. Seeded, so the same seed gives the same drop.
 */
import { listOf, type Block, type Node } from "./parse";
import type { Item } from "./match";
import { itemTiers, tierLists, USER_HIDDEN_TIER } from "./recipe";

export type Scenario = "area" | "boss" | "juiced" | "random";
export const SCENARIOS: { id: Scenario; name: string; text: string }[] = [
  { id: "area", name: "Typical area", text: "What one area drops: mostly gear, some currency" },
  { id: "boss", name: "Boss kill", text: "A boss: rares, uniques and better currency" },
  { id: "juiced", name: "Juiced map", text: "A full map with every mechanic: lots of everything" },
];

/** The random loot generator (the only loot choice on the site's previews, the owner 2026-12-09): anything
 * from the whole pool, any tier, any amount, with a different mix on every press. */
export const RANDOM: { id: Scenario; name: string; text: string } = { id: "random", name: "Random loot", text: "A fully random drop from every kind of item, any tier" };

/** Small seeded random numbers (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Item class from a gear base name (the base's lists carry names only). */
export function classOf(base: string): string | null {
  const w = base.split(" ").pop() ?? "";
  const table: [RegExp, string][] = [
    [/^Ring$/, "Rings"], [/^Amulet$/, "Amulets"], [/^Belt$/, "Belts"],
    [/^(Crossbow|Cannon)$/, "Crossbows"], [/^(Bow|Shortbow)$/, "Bows"], [/^Spear$/, "Spears"], [/^Wand$/, "Wands"],
    [/^Quarterstaff$/, "Quarterstaves"], [/^Staff$/, "Staves"], [/^Sceptre$/, "Sceptres"], [/^Talisman$/, "Talismans"],
    [/^Focus$/, "Foci"], [/^Quiver$/, "Quivers"], [/^Buckler$/, "Bucklers"], [/^Targe$/, "Targes"], [/^Shield$/, base.endsWith("Crest Shield") ? "Crest Shields" : "Tower Shields"],
    [/^Greatsword$/, "Two Hand Swords"], [/^(Sword|Shortsword|Longsword|Blade|Sabre|Machete|Khanda)$/, "One Hand Swords"],
    [/^(Dagger|Dirk|Knife|Kris)$/, "Daggers"], [/^Trap$/, "Traps"],
    [/^(Greathammer|Maul|Greatclub)$/, "Two Hand Maces"], [/^(Mace|Club|Hammer|Pick)$/, "One Hand Maces"],
    [/^(Cuffs|Gauntlets|Mitts|Bracers|Wraps|Gloves)$/, "Gloves"],
    [/^(Sabatons|Shoes|Greaves|Sandals|Boots|Slippers|Leggings)$/, "Boots"],
    [/^(Tiara|Crown|Helm|Greathelm|Cap|Mask|Hood|Circlet)$/, "Helmets"],
    [/^(Mantle|Coat|Armour|Mail|Jacket|Cuirass|Robe|Raiment|Garb|Vest|Plate|Vestments)$/, "Body Armours"],
    [/^Charm$/, "Charms"], [/^Flask$/, base.includes("Mana") ? "Mana Flasks" : "Life Flasks"], [/^Jewel$|^(Ruby|Emerald|Sapphire)$/, "Jewels"],
  ];
  return table.find(([re]) => re.test(w))?.[1] ?? null;
}

const value = (b: Block | undefined, kw: string) => {
  const l = b?.lines.find((x) => x.startsWith(kw));
  return l ? listOf(l).values : [];
};

interface Bucket { type: string; tiers: { tier: string; items: string[]; cls: string | null; rarity: Item["rarity"] }[] }

/** How often each kind of drop shows up, per scenario (relative weights). */
const MIX: Record<string, Record<string, number>> = {
  area: { gear: 52, currency: 12, gold: 6, "sockets->general": 3, gems: 4, waystone: 4, "currency->splinter": 2, "currency->essence": 2, "currency->omen": 0.4, "currency->catalysts": 0.8, "currency->emotions": 0.8, uniques: 1.6, "fragments->generic": 0.8, "jewels->generic": 0.8, flask: 3, charm: 1.2, "relics->generic": 0.4, "currency->leveling": 2, "gems->lineage": 0.2 },
  boss: { gear: 30, currency: 18, gold: 4, "sockets->general": 4, gems: 5, waystone: 6, "currency->splinter": 2, "currency->essence": 3, "currency->omen": 2, "currency->catalysts": 2, "currency->emotions": 2, uniques: 7, "fragments->generic": 3, "jewels->generic": 2, flask: 1, charm: 1, "relics->generic": 1, "currency->leveling": 1, "gems->lineage": 1, "maplike->special": 0.5 },
  juiced: { gear: 34, currency: 20, gold: 6, "sockets->general": 4, gems: 4, waystone: 8, "currency->splinter": 7, "currency->essence": 4, "currency->omen": 1.5, "currency->catalysts": 3, "currency->emotions": 3, uniques: 4, "fragments->generic": 3, "jewels->generic": 2, flask: 1, charm: 1.5, "relics->generic": 1, "gems->lineage": 0.6, "maplike->special": 0.3 },
};
// Random: every kind of drop about as likely (gear a bit more), tiers nearly even, any rarity.
MIX.random = Object.fromEntries([...new Set([...Object.keys(MIX.area), ...Object.keys(MIX.boss), ...Object.keys(MIX.juiced)])].map((k) => [k, k === "gear" ? 8 : 1]));
const COUNT: Record<Scenario, number> = { area: 34, boss: 28, juiced: 56, random: 40 };
/** Tier odds: tier i (0 = best) weighs (i + 1) ^ steep. Lower is kinder. */
const STEEP: Record<Scenario, number> = { area: 2.4, boss: 1.3, juiced: 1.7, random: 0.5 };
const GEAR_RARITY: Record<Scenario, [number, number, number]> = { area: [45, 40, 15], boss: [10, 30, 60], juiced: [25, 40, 35], random: [34, 33, 33] };
/** Early bases, for campaign drops (the base's gear lists are endgame bases). */
const LEVELING_BASES = ["Crude Bow", "Makeshift Crossbow", "Broadhead Quiver", "Hardwood Spear", "Wooden Buckler", "Wrapped Quarterstaff", "Withered Wand", "Rattling Sceptre",
  "Twig Focus", "Wooden Club", "Felled Greatclub", "Splintered Tower Shield", "Wooden Talisman", "Ashen Staff", "Rusted Cuirass", "Leather Vest", "Tattered Robe", "Quilted Vest",
  "Rusted Greathelm", "Leather Cap", "Twig Circlet", "Stocky Mitts", "Suede Bracers", "Rough Greaves", "Leather Shoes", "Straw Sandals", "Rawhide Belt", "Linen Belt", "Wide Belt",
  "Iron Ring", "Lazuli Ring", "Ruby Ring", "Sapphire Ring", "Topaz Ring", "Crimson Amulet", "Azure Amulet", "Amber Amulet", "Jade Amulet"];
/**
 * Endgame gear bases, for filters whose lists don't name any (the site's own rules sort gear by
 * class and rarity, not by base name). Without them a pile had no gear at all, so nothing in it
 * was ever hidden. Names only: one or two per item class.
 */
const ENDGAME_BASES = ["Gemini Bow", "Obliterator Bow", "Siege Crossbow", "Desolate Crossbow", "Primed Quiver", "Visceral Quiver", "Flying Spear", "Grand Spear", "Ornate Buckler", "Desert Buckler",
  "Aegis Quarterstaff", "Striking Quarterstaff", "Attuned Wand", "Siphoning Wand", "Shrine Sceptre", "Omen Sceptre", "Sacred Focus", "Druidic Focus", "Marauding Mace", "Flanged Mace",
  "Massive Greathammer", "Ruination Maul", "Royal Tower Shield", "Vaal Crest Shield", "Golden Targe", "Fury Talisman", "Thunder Talisman", "Sanctified Staff", "Voltaic Staff",
  "Soldier Cuirass", "Ornate Plate", "Corsair Coat", "Sleek Jacket", "Sacramental Robe", "Conjurer Mantle", "Death Mail", "Falconer's Jacket", "Imperial Greathelm", "Divine Crown", "Trapper Hood",
  "Sandsworn Tiara", "Soaring Mask", "Gladiatorial Helm", "Vaal Gloves", "Ornate Mitts", "Blacksteel Gauntlets", "Grand Bracers", "Gleaming Cuffs", "Vaal Wraps", "Dragonscale Boots",
  "Vaal Greaves", "Fortress Sabatons", "Luxurious Slippers", "Quickslip Shoes", "Sekhema Sandals"];
const ENDGAME_JEWELRY = ["Gloam Ring", "Dusk Ring", "Penumbra Ring", "Tenebrous Ring", "Breach Ring", "Two-Stone Ring", "Gloam Amulet", "Dusk Amulet", "Penumbra Amulet", "Tenebrous Amulet", "Sinew Belt", "Stalking Belt", "Invoking Belt"];
const FLASKS = ["Lesser", "Medium", "Greater", "Grand", "Giant", "Colossal", "Gargantuan", "Transcendent", "Ultimate"];

function buckets(nodes: Node[]): Map<string, Bucket> {
  const out = new Map<string, Bucket>();
  for (const [type, tiers] of tierLists(nodes)) {
    const where = itemTiers(tiers);
    const list = tiers
      .filter((t) => t.tier !== USER_HIDDEN_TIER && t.tier !== "exhide" && t.tier !== "restex")
      .map((t) => {
        const b = t.blocks[0];
        const cls = value(b, "Class");
        const rar = value(b, "Rarity").find((r) => ["Normal", "Magic", "Rare", "Unique"].includes(r)) as Item["rarity"] | undefined;
        return { tier: t.tier, items: t.items.filter((i) => where.get(i) === t.tier), cls: cls.length === 1 ? cls[0] : null, rarity: rar ?? (type === "uniques" ? "Unique" : "Normal") };
      })
      .filter((t) => t.items.length);
    if (list.length) out.set(type, { type, tiers: list });
  }
  return out;
}

/** A random drop for a stage (area level) and scenario. */
export function rollLoot(nodes: Node[], { seed, areaLevel, scenario }: { seed: number; areaLevel: number; scenario: Scenario }): Item[] {
  const rand = rng(seed * 7919 + areaLevel);
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const pickW = <T,>(xs: T[], w: (x: T, i: number) => number): T => {
    const ws = xs.map((x, i) => w(x, i));
    let r = rand() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < xs.length; i++) if ((r -= ws[i]) <= 0) return xs[i];
    return xs[xs.length - 1];
  };
  const campaign = areaLevel < 65;
  const all = buckets(nodes);
  const listed = [...new Set([...(all.get("rr")?.tiers ?? []), ...(all.get("exoticbases")?.tiers ?? [])].flatMap((t) => t.items))].filter((b) => classOf(b));
  const gearBases = listed.length ? listed : ENDGAME_BASES;
  const listedJewelry = [...new Set((all.get("rr->jewellery")?.tiers ?? []).flatMap((t) => t.items))];
  const jewelry = listedJewelry.length ? listedJewelry : ENDGAME_JEWELRY;
  const charms = [...new Set((all.get("endgame->charms")?.tiers ?? []).flatMap((t) => t.items))];
  const mix = Object.entries(MIX[scenario]).filter(([k]) => {
    if (campaign && (k === "waystone" || k === "fragments->generic" || k === "maplike->special" || k === "currency->catalysts" || k === "currency->emotions" || k === "relics->generic")) return false;
    if (!campaign && k === "currency->leveling") return false;
    if (["gear", "gold", "waystone", "gems", "flask", "charm"].includes(k)) return k !== "gear" || gearBases.length > 0;
    return all.has(k);
  });
  const isRandom = scenario === "random";
  const lvl = (spread = 2) => Math.max(1, Math.min(86, areaLevel + int(-spread, 1)));
  // Random loot: every kind of item the filter knows about can show up, and each press draws its own
  // "luck" first (how much of each kind, how kind the tiers are, what rarities gear has), so one pile
  // is mostly currency, the next is full of uniques, splinters or rare gear.
  if (isRandom) {
    for (const k of all.keys()) if (!mix.some(([m]) => m === k) && !/hide|exhide|restex|leveling/.test(k)) mix.push([k, 1]);
    // Gear is one kind among dozens of currency lists: keep it about a third of an average pile.
    for (const e of mix) if (e[0] === "gear") e[1] = mix.length * 0.5; else if (e[0] === "uniques") e[1] = 3;
    for (const e of mix) e[1] *= Math.exp((rand() + rand() + rand() - 1.5) * 2.4);
  }
  const steep = isRandom ? 0.15 + rand() * 1.4 : STEEP[scenario];
  const gearOdds: [number, number, number, number] = isRandom ? [rand(), rand(), rand(), rand() * 0.25] : [...GEAR_RARITY[scenario], 0];
  const out: Item[] = [];
  const count = isRandom ? int(24, 72) : campaign ? Math.round(COUNT[scenario] * 0.8) : COUNT[scenario];
  for (let n = 0; n < count; n++) {
    const [kind] = pickW(mix, ([, w]) => w);
    if (kind === "gear") {
      const base = campaign && rand() < 0.85 ? LEVELING_BASES[int(0, LEVELING_BASES.length - 1)]
        : rand() < 0.16 && jewelry.length ? jewelry[int(0, jewelry.length - 1)] : gearBases[int(0, gearBases.length - 1)];
      const rarity = pickW(["Normal", "Magic", "Rare", "Unique"] as const, (_, i) => gearOdds[i]);
      out.push({ baseType: base, class: classOf(base) ?? "Rings", rarity, areaLevel, itemLevel: lvl(isRandom ? 8 : 2), identified: rarity === "Rare" || rarity === "Unique" ? false : undefined,
        quality: rand() < (isRandom ? 0.25 : 0.1) ? int(5, 20) : 0, sockets: rand() < (isRandom ? 0.3 : 0.12) ? int(1, 3) : 0,
        ...(isRandom && rand() < 0.08 ? { corrupted: true } : {}), ...(isRandom && rand() < 0.01 ? { mirrored: true } : {}) });
    } else if (kind === "gold") {
      const base = campaign ? 20 + areaLevel * 6 : 300 + (areaLevel - 60) * 60;
      out.push({ baseType: "Gold", class: "Gold", rarity: "Normal", areaLevel, stackSize: Math.round(base * (0.4 + rand() * (scenario === "area" ? 1.2 : isRandom ? 6 : 2.2))) });
    } else if (kind === "waystone") {
      const tier = Math.max(1, Math.min(16, isRandom ? int(1, 16) : areaLevel - 64 + int(-2, 1)));
      const rarity = pickW(["Normal", "Magic", "Rare"] as const, (_, i) => [50, 30, 20][i]);
      out.push({ baseType: `Waystone (Tier ${tier})`, class: "Waystones", rarity, areaLevel, itemLevel: lvl(), waystoneTier: tier });
    } else if (kind === "gems") {
      const which = pickW([["Uncut Skill Gem", "Uncut Skill Gems"], ["Uncut Support Gem", "Uncut Support Gems"], ["Uncut Spirit Gem", "Uncut Spirit Gems"]], (_, i) => [5, 4, 1][i]);
      const top = campaign ? Math.max(1, Math.min(14, Math.floor(areaLevel / 5) + 1)) : areaLevel >= 78 ? 20 : 17;
      const level = Math.max(1, top - Math.floor(rand() * rand() * (campaign ? 4 : 5)));
      out.push({ baseType: which[0], class: which[1], rarity: "Normal", areaLevel, itemLevel: level, gemLevel: level });
    } else if (kind === "flask") {
      const step = Math.max(0, Math.min(FLASKS.length - 1, Math.floor(areaLevel / 9) + int(-1, 0)));
      const kindF = rand() < 0.6 ? "Life" : "Mana";
      out.push({ baseType: `${FLASKS[step]} ${kindF} Flask`, class: `${kindF} Flasks`, rarity: pickW(["Normal", "Magic"] as const, (_, i) => [55, 45][i]), areaLevel, itemLevel: lvl(), quality: rand() < 0.15 ? int(5, 20) : 0 });
    } else if (kind === "charm") {
      if (!charms.length) continue;
      out.push({ baseType: charms[int(0, charms.length - 1)], class: "Charms", rarity: pickW(["Normal", "Magic"] as const, (_, i) => [50, 50][i]), areaLevel, itemLevel: lvl() });
    } else {
      const b = all.get(kind)!;
      const t = pickW(b.tiers, (_, i) => Math.pow(i + 1, steep));
      const name = t.items[int(0, t.items.length - 1)];
      const cls = t.cls ?? (kind === "uniques" ? classOf(name) : null) ?? (kind.startsWith("currency") ? "Stackable Currency" : kind === "sockets->general" ? "Augment" : kind === "jewels->generic" ? "Jewels" : "Stackable Currency");
      const stack = kind === "currency" || kind.startsWith("currency->leveling") || kind.includes("splinter") ? (t === b.tiers[b.tiers.length - 1] || kind.includes("splinter") ? int(1, kind.includes("splinter") ? (isRandom ? 40 : 12) : isRandom ? 20 : 4) : 1) : 1;
      const rarity = kind === "jewels->generic" ? pickW(["Magic", "Rare"] as const, (_, i) => [60, 40][i]) : t.rarity;
      out.push({ baseType: name, class: cls, rarity, areaLevel, itemLevel: lvl(), stackSize: stack, identified: rarity === "Unique" ? false : undefined });
    }
  }
  return out;
}
