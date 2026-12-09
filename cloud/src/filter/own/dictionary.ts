/**
 * The poe2filters.com item dictionary: which tier every stackable item is in.
 *
 * Written for poe2filters.com. Item names are the game's (read from Grinding Gear Games' public
 * trade data, pathofexile.com/api/trade2/data); the tiers are this site's own judgment of how
 * rare and how useful each item is. Nothing here uses trade prices.
 *
 * Ranks: S (best) A B C D E. How strict a filter is decides which ranks still show (rules.ts).
 * To change a tier, move the name. A name that isn't in any list is shown by the
 * "new and unknown items" rule, with an alert, until it gets a tier.
 */
export type Rank = "S" | "A" | "B" | "C" | "D" | "E";
export type Group = "currency" | "socket" | "fragment" | "gem" | "map" | "unique" | "jewel" | "flask" | "gear" | "gold" | "quest" | "craft" | "misc" | "unknown";

export interface Family {
  /** Rule type, e.g. "currency" or "currency->essence" (the editor's tier lists use it). */
  type: string;
  /** Name of the section in the file and of the list in the editor. */
  title: string;
  group: Group;
  /** The lowest rank that may ever be hidden; ranks above it always show. */
  hideFrom?: Rank;
  tiers: Partial<Record<Rank, string[]>>;
}

const each = (prefix: string, names: string[], suffix = "") => names.map((n) => `${prefix}${n}${suffix}`);

const RUNES = ["Desert", "Glacial", "Storm", "Iron", "Body", "Mind", "Rebirth", "Inspiration", "Stone", "Vision", "Robust", "Adept", "Resolve", "Ward", "Charging"];
const ESSENCES = ["the Body", "the Mind", "Enhancement", "Abrasion", "Flames", "Insulation", "Ice", "Thawing", "Electricity", "Grounding", "Ruin", "Command", "Battle", "Sorcery", "Haste", "Alacrity", "the Infinite", "Seeking", "Opulence"];
const CATALYSTS = ["Flesh", "Neural", "Carapace", "Uul-Netol's", "Xoph's", "Tul's", "Esh's", "Chayula's", "Reaver", "Sibilant", "Skittering", "Adaptive", "Necrotic"];

export const CURRENCY: Family = {
  type: "currency", title: "Currency", group: "currency", hideFrom: "D",
  tiers: {
    S: ["Mirror of Kalandra", "Hinekora's Lock", "Perfect Jeweller's Orb", "Fracturing Orb", "Perfect Exalted Orb", "Perfect Chaos Orb"],
    A: ["Divine Orb", "Orb of Annulment", "Greater Jeweller's Orb", "Perfect Regal Orb", "Greater Chaos Orb", "Orb of Chance"],
    B: ["Chaos Orb", "Exalted Orb", "Greater Exalted Orb", "Greater Regal Orb", "Vaal Orb", "Gemcutter's Prism", "Lesser Jeweller's Orb", "Orb of Alchemy", "Perfect Orb of Augmentation", "Perfect Orb of Transmutation", "Cryptic Key", "Exotic Coinage"],
    C: ["Regal Orb", "Artificer's Orb", "Glassblower's Bauble", "Arcanist's Etcher", "Greater Orb of Augmentation", "Greater Orb of Transmutation"],
    D: ["Armourer's Scrap", "Blacksmith's Whetstone", "Orb of Augmentation", "Orb of Transmutation", "Regal Shard", "Chance Shard"],
    E: ["Scroll of Wisdom", "Transmutation Shard", "Artificer's Shard"],
  },
};

/** Vaal temple currency: new enough that every piece is shown clearly. */
export const VAAL: Family = {
  type: "currency->vaal", title: "Vaal temple currency", group: "currency",
  tiers: {
    A: ["Architect's Orb", "Core Destabiliser", "Orb of Extraction", "Yaomac's Orb of Sacrifice", "Kopec's Orb of Sacrifice", "Kamasa's Orb of Sacrifice", "Yugul's Orb of Sacrifice"],
    B: ["Crystallised Corruption", "Ancient Infuser", "Vaal Cultivation Orb", "Vaal Catalysing Infuser", "Guatelitzi's Thesis", "Citaqualotl's Thesis", "Jiquani's Thesis", "Quipolatl's Thesis"],
    C: ["Vaal Armourer's Infuser", "Vaal Blacksmith's Infuser", "Vaal Arcanist's Infuser", "Vaal Siphoner"],
  },
};

export const ESSENCE: Family = {
  type: "currency->essence", title: "Essences", group: "currency", hideFrom: "D",
  tiers: {
    A: [...each("Perfect Essence of ", ESSENCES), "Essence of Hysteria", "Essence of Delirium", "Essence of Horror", "Essence of Insanity", "Essence of the Abyss", "Essence of the Breach"],
    C: each("Greater Essence of ", ESSENCES),
    D: each("Essence of ", ESSENCES),
    E: each("Lesser Essence of ", ESSENCES),
  },
};

export const OMEN: Family = {
  type: "currency->omen", title: "Omens", group: "currency",
  tiers: {
    S: ["Omen of Whittling", "Omen of Sinistral Erasure", "Omen of Dextral Erasure", "Omen of Sinistral Annulment", "Omen of Dextral Annulment", "Omen of Light"],
    A: ["Omen of Sanctification", "Omen of Corruption", "Omen of Greater Exaltation", "Omen of Sinistral Exaltation", "Omen of Dextral Exaltation", "Omen of Homogenising Exaltation", "Omen of Homogenising Coronation", "Omen of Catalysing Exaltation", "Omen of Dextral Crystallisation", "Omen of Sinistral Crystallisation", "Omen of Sinistral Necromancy", "Omen of Dextral Necromancy", "Omen of Abyssal Echoes", "Omen of the Sovereign", "Omen of the Liege", "Omen of the Blackblooded", "Omen of Putrefaction", "Omen of Chance", "Omen of the Ancients", "Omen of Greater Annulment", "Omen of Sinistral Alchemy", "Omen of Dextral Alchemy", "Omen of Sinistral Coronation", "Omen of Dextral Coronation", "Omen of Recombination"],
    B: ["Omen of Refreshment", "Omen of Resurgence", "Omen of Amelioration", "Omen of Answered Prayers", "Omen of the Hunt", "Omen of Reinforcements", "Omen of Secret Compartments", "Omen of Gambling", "Omen of Bartering", "Omen of the Blessed", "Omen of Chaotic Rarity", "Omen of Chaotic Quantity", "Omen of Chaotic Monsters", "Omen of Chaotic Effectiveness"],
  },
};

export const CATALYST: Family = {
  type: "currency->catalyst", title: "Catalysts", group: "currency", hideFrom: "D",
  tiers: {
    B: each("Refined ", CATALYSTS, " Catalyst"),
    C: each("", CATALYSTS, " Catalyst"),
  },
};

export const EMOTION: Family = {
  type: "currency->emotion", title: "Liquid emotions", group: "currency", hideFrom: "D",
  tiers: {
    A: ["Ancient Potent Liquid Melancholy", "Ancient Potent Liquid Ferocity", "Ancient Potent Liquid Contempt", "Potent Liquid Melancholy", "Potent Liquid Ferocity", "Potent Liquid Contempt", "Ancient Concentrated Liquid Fear", "Ancient Concentrated Liquid Suffering", "Ancient Concentrated Liquid Isolation"],
    B: ["Concentrated Liquid Fear", "Concentrated Liquid Suffering", "Concentrated Liquid Isolation", "Ancient Liquid Paranoia", "Ancient Liquid Envy", "Ancient Liquid Disgust", "Ancient Liquid Despair"],
    C: ["Liquid Paranoia", "Liquid Envy", "Liquid Disgust", "Liquid Despair", "Ancient Diluted Liquid Ire", "Ancient Diluted Liquid Guilt", "Ancient Diluted Liquid Greed"],
    D: ["Diluted Liquid Ire", "Diluted Liquid Guilt", "Diluted Liquid Greed"],
  },
};

export const ABYSS: Family = {
  type: "currency->abyss", title: "Abyssal bones", group: "currency", hideFrom: "D",
  tiers: {
    A: ["Amanamu's Gaze", "Tecrod's Gaze", "Kurgal's Gaze", "Ulaman's Gaze"],
    B: ["Ancient Jawbone", "Ancient Rib", "Ancient Collarbone", "Altered Collarbone", "Preserved Cranium", "Preserved Vertebrae"],
    C: ["Preserved Jawbone", "Preserved Rib", "Preserved Collarbone"],
    D: ["Gnawed Jawbone", "Gnawed Rib", "Gnawed Collarbone"],
  },
};

export const EXPEDITION: Family = {
  type: "currency->expedition", title: "Expedition and verisium", group: "currency", hideFrom: "D",
  tiers: {
    A: ["Aldur's Saga", "Medved's Saga", "Vorana's Saga", "Uhtred's Saga", "Olroth's Saga", "Medved's Crest of the Circle", "Vorana's Crest of the Scythe", "Uhtred's Crest of the Chalice", "Olroth's Crest of the Sun", "The Runebinder's Alloy", "The Runefather's Alloy", "Perfect Flux"],
    B: ["Exceptional Verisium", "Liquid Verisium", "Sovereign Alloy", "Celestial Alloy", "Transcendent Alloy", "Mystic Alloy", "Prismatic Alloy", "Venerable Starlit Ore", "Revered Starlit Ore", "Veridical Starlit Ore", "Warding Starlit Ore", "Void Flux"],
    C: ["Verisium", "Runic Alloy", "Adaptive Alloy", "Protective Alloy", "Expansive Alloy", "Swift Alloy", "Cyclonic Alloy", "Blazing Flux", "Chilling Flux", "Crackling Flux", "Broken Circle Artifact", "Black Scythe Artifact", "Order Artifact", "Sun Artifact"],
  },
};

export const RUNE: Family = {
  type: "sockets->rune", title: "Runes", group: "socket", hideFrom: "D",
  tiers: {
    A: ["Masterwork Rune", "Aldur's Legacy", "Passion of Aldur", "Breath of Aldur", "Ire of Aldur", "Betrayal of Aldur", "Serle's Triumph", "Cadigan's Epiphany", "Astrid's Creativity", "Uhtred's Sidereus", "Kolr's Hunt", "Vorana's Carnage", "Thrud's Might", "Medved's Tending", "Katla's Gloom"],
    B: [
      ...each("Perfect ", RUNES, " Rune"),
      "Greater Rune of Leadership", "Greater Rune of Tithing", "Greater Rune of Alacrity", "Greater Rune of Nobility",
      "Hedgewitch Assandra's Rune of Wisdom", "Saqawal's Rune of the Sky", "Fenumus' Rune of Agony", "Farrul's Rune of Grace", "Farrul's Rune of the Chase", "Craiceann's Rune of Warding", "Saqawal's Rune of Memory", "Saqawal's Rune of Erosion", "Farrul's Rune of the Hunt", "Craiceann's Rune of Recovery", "Courtesan Mannan's Rune of Cruelty", "Thane Grannell's Rune of Mastery", "Fenumus' Rune of Spinning", "Countess Seske's Rune of Archery", "Thane Girt's Rune of Wildness", "Fenumus' Rune of Draining", "Thane Myrk's Rune of Summer", "Lady Hestra's Rune of Winter", "Thane Leld's Rune of Spring", "The Greatwolf's Rune of Claws", "The Greatwolf's Rune of Willpower",
      ...each("Ancient Rune of ", ["Splinters", "Dueling", "the Titan", "Shattering", "Prowess", "Control", "Discovery", "Decay", "Witchcraft", "the Horde", "Animosity", "Detonation", "Retaliation"]),
    ],
    C: [
      ...each("Greater ", RUNES, " Rune"),
      ...each("Rune of ", ["Vitality", "the Hunt", "Acrobatics", "Culmination", "Renown", "Accumulation", "Foundations", "the Prism", "the Blossom", "Consistency", "Reach", "Vital Flame", "Confrontation"]),
      ...each("Warding Rune of ", ["Reinforcement", "Protection", "Disintegration", "Desperation", "Symbiosis", "Courage", "Stability", "Glancing", "Heart", "Nourishment", "Annihilation", "Armature", "Obsession", "Equinox", "Salvaging", "Bodyguards", "Hollowing"]),
    ],
    D: each("", RUNES, " Rune"),
    E: each("Lesser ", RUNES.filter((r) => r !== "Charging"), " Rune"),
  },
};

/** Runes that carry a unique item's power. */
export const LEGACY: Family = {
  type: "sockets->legacy", title: "Legacy runes", group: "socket",
  tiers: {
    A: each("Legacy of ", ["Bramblejack", "Blackbraid", "Edyrn's Tusks", "Kingsguard", "Bristleboar", "Foxshade", "Ashrend", "Briskwrap", "The Unleashed", "Horns of Bynden", "Wings of Caelyn", "Ezomyte Peak", "Deidbell", "Elevore", "Starkonja's Head", "Crown of Thorns", "Greymake", "Erian's Cobble", "The Smiling Knight", "The Vile Knight", "Northpaw", "Candlemaker", "Deathblow", "Legionstride", "Trampletoe", "Briarpatch", "Bushwhack", "Wanderlust", "The Knight-errant", "Obern's Bastion", "Dionadair", "Wulfsbane", "Chernobog's Pillar", "Alkem Eira", "Oaksworn", "Dunkelhalt", "Rondel de Ezo", "Brynhand's Mark", "Trenchtimbre", "Mjölner", "Twisted Empyrean", "Hoghunt", "Hrimnor's Hymn", "Brain Rattler", "Lifesprig", "Duality", "Tyranny's Grip", "The Sentry", "Adonia's Ego", "Cursecarver", "Dusk Vigil", "The Blood Thorn", "Quill Rain", "Ironbound", "Amor Mandragora", "Spiteful Floret", "Svalinn", "Keeper of the Arc", "Olrovasara", "A Worthy Foe", "Serle's Grit", "Runeseeker's Call", "Facebreaker"]),
  },
};

export const SOUL_CORE: Family = {
  type: "sockets->soulcore", title: "Soul cores", group: "socket", hideFrom: "D",
  tiers: {
    A: ["Atziri's Soul Core of Devotion", "Atziri's Soul Core of Vitality", "Atziri's Soul Core of Alacrity", "Atziri's Soul Core of Inoculation"],
    B: [
      "Hayoxi's Soul Core of Heatproofing", "Zalatl's Soul Core of Insulation", "Topotante's Soul Core of Dampening", "Atmohua's Soul Core of Retreat", "Quipolatl's Soul Core of Flow", "Tzamoto's Soul Core of Ferocity", "Uromoti's Soul Core of Attenuation", "Opiloti's Soul Core of Assault", "Guatelitzi's Soul Core of Endurance", "Xopec's Soul Core of Power", "Estazunti's Soul Core of Convalescence", "Tacati's Soul Core of Affliction", "Cholotl's Soul Core of War", "Citaqualotl's Soul Core of Foulness", "Xipocado's Soul Core of Dominion",
      ...each("Jiquani's Soul Core of ", ["Automation", "Malediction", "Targeting", "Rallying", "Radiance", "Severing", "Rippling", "Quaking", "Munitions", "Snares", "Abundance", "Squalls", "Thundering"]),
    ],
    C: each("Soul Core of ", ["Tacati", "Opiloti", "Jiquani", "Zalatl", "Citaqualotl", "Puhuarte", "Tzamoto", "Xopec", "Azcapa", "Topotante", "Quipolatl", "Ticaba", "Atmohua", "Cholotl", "Zantipi", "Vizoma"]),
  },
};

/** Talisman idols and the other things that go into sockets. */
export const IDOL: Family = {
  type: "sockets->idol", title: "Idols and other augments", group: "socket", hideFrom: "D",
  tiers: {
    A: ["Raven-Touched Shard"],
    B: [...each("Idol of ", ["Sirrius", "Thruldana", "Grold", "Eeshta", "Egrin", "Maxarius", "Ralakesh", "the Sycophant", "the Martyr", "the Pharisee", "Greust", "Yeena", "Eramir", "Oak", "Alira", "Kraityn", "Silk"]), "Emergent Vigour", "Emergent Possibility", "Emergent Protection", "Emergent Instinct", "Carved Cunning", "Carved Majesty", "Carved Mischief", "Carved Tenacity"],
    C: each("", ["Bear", "Primate", "Stag", "Boar", "Snake", "Wolf", "Cat", "Owl", "Ox", "Fox", "Rabbit", "Hawk", "Panther", "Stoat"], " Idol"),
  },
};

export const FRAGMENT: Family = {
  type: "fragments", title: "Fragments, keys and boss items", group: "fragment",
  tiers: {
    S: ["Primary Calamity Fragment", "Secondary Calamity Fragment", "Tertiary Calamity Fragment", "The Arbiter's Reliquary Key", "Zarokh's Reliquary Key: Temporalis", "Olroth's Reliquary Key", "Xesht's Reliquary Key", "The Trialmaster's Reliquary Key"],
    A: ["Ancient Crisis Fragment", "Faded Crisis Fragment", "Weathered Crisis Fragment", "Simulacrum", "Breachstone", "An Audience with the King", "Kulemak's Invitation", "Cowardly Fate", "Deadly Fate", "Victorious Fate", "Origin Spark", "Origin Cradle", "Origin Core", "Idol of Estazunti", "Call of the Shadows", "Head of the King", "Expedition Logbook", "Twilight Reliquary Key", "Ritualistic Reliquary Key", "Tangmazu's Reliquary Key", "Azmeri Reliquary Key", "Zarokh's Reliquary Key: Against the Darkness", "Raven's Reflection", "The Triskelion Reforged"],
    B: ["Sacred Bloom", "Lavish Wombgift", "Ornate Wombgift", "Banded Wombgift", "Signet Wombgift", "Revelatory Wombgift"],
    C: ["Simulacrum Splinter", "Breach Splinter", "Petition Splinter", "Runic Splinter"],
  },
};

/** Support gems that drop finished and carry a name. */
export const LINEAGE: Family = {
  type: "gems->lineage", title: "Lineage support gems", group: "gem",
  tiers: {
    S: ["Atalui's Bloodletting", "Einhar's Beastrite", "Brutus' Brain", "Uruk's Smelting", "Paquate's Pact", "Vilenta's Propulsion", "Ailith's Chimes", "Tecrod's Revenge", "Doedre's Undoing", "Ratha's Assault", "Arjun's Medal", "Kaom's Madness", "Sione's Temper", "Ixchel's Torment", "Romira's Requital", "Tawhoa's Tending", "Dominus' Grasp", "Dialla's Desire", "Kalisa's Crescendo", "Kulemak's Dominion", "Amanamu's Tithe", "Xoph's Pyre", "Esh's Radiance", "Tul's Stillness", "Uul-Netol's Embrace", "Rakiata's Flow", "Garukhan's Resolve", "Tasalio's Rhythm", "Tacati's Ire", "Rigwald's Ferocity", "Khatal's Rejuvenation", "Bhatair's Vengeance", "Uhtred's Exodus", "Uhtred's Omen", "Uhtred's Augury", "Daresso's Passion", "Ahn's Citadel", "Atziri's Allure", "Hayoxi's Fulmination", "Zarokh's Refrain", "Kurgal's Leash", "Varashta's Blessing", "Arbiter's Ignition", "Arakaali's Lust", "Xibaqua's Rending", "Guatelitzi's Ablation", "Atziri's Communion", "Atziri's Impatience", "Zerphi's Infamy", "Zarokh's Revolt", "Oisín's Oath", "Cirel's Cultivation", "Morgana's Tempest", "Her Declaration", "Prototype Seventeen", "Seraph's Heart", "Uhtred's Rite", "Trickster's Shard", "Arbiter's Reach", "Tangmazu's Thurible", "Esh's Prowess", "Breachlord's Rift", "Breachlord's Amalgam", "Vruun's Aftermath", "Vruun's Inevitability", "Uhtred's Constellation", "Medved's Felling", "Vorana's Siege", "Styrn's Mountain", "Styrn's Ferocity", "Styrn's Anthem", "Catha's Brilliance", "Mórrigan's Insight", "Tul's Avalanche", "Olroth's Hubris", "Olroth's Conviction"],
  },
};

/** Every family with name lists, in file order (the first rule that lists an item wins). */
export const FAMILIES: Family[] = [CURRENCY, VAAL, OMEN, ESSENCE, CATALYST, EMOTION, ABYSS, EXPEDITION, RUNE, LEGACY, SOUL_CORE, IDOL, FRAGMENT, LINEAGE];

/** Every name the dictionary tiers (for the "new item" check against the game's item list). */
export function knownNames(): Set<string> {
  const out = new Set<string>();
  for (const f of FAMILIES) for (const names of Object.values(f.tiers)) for (const n of names ?? []) out.add(n);
  return out;
}
