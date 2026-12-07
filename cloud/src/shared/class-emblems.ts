/**
 * Class medallions (the class picker on the site and in the editor): our own symbols, drawn as
 * strokes in a 100x100 box, and a short line per class. Styled after the game site's round class
 * medallions; no game art is used.
 */
export const CLASS_GLYPH: Record<string, string> = {
  Any: "M50 22 A28 28 0 1 1 49.9 22 Z M36 50 H64 M50 36 V64",
  Warrior: "M28 74 L58 44 M54 30 L72 48 L64 56 L46 38 Z M60 26 L76 42 M24 70 L32 78",
  Mercenary: "M22 50 H78 M30 38 Q50 26 70 38 M30 62 Q50 74 70 62 M70 45 L80 50 L70 55 M42 44 V56",
  Ranger: "M36 20 Q72 50 36 80 M36 20 V80 M28 50 H80 M72 43 L82 50 L72 57 M30 46 L24 50 L30 54",
  Huntress: "M26 74 L74 26 M64 22 L78 22 L78 36 M30 64 L36 70 M24 76 L30 82",
  Monk: "M28 78 L72 22 M24 74 L32 82 M68 18 L76 26 M44 58 L56 42",
  Witch: "M50 16 L58 40 L50 84 L42 40 Z M36 30 Q50 20 64 30 M44 52 H56",
  Sorceress: "M50 14 V86 M38 26 L50 14 L62 26 M36 48 Q50 34 64 48 M42 66 H58",
  Druid: "M50 18 Q76 40 50 82 Q24 40 50 18 M50 28 V74 M50 44 L40 36 M50 56 L60 48",
  // PoE2 1.0 (shown once LAUNCH_1_0 is on): crossed rapier and parrying blade; a hooded dagger.
  Duelist: "M26 76 L70 24 M64 22 L74 22 L74 32 M34 60 L42 68 M74 76 L44 46 M70 66 L78 74",
  Shadow: "M50 14 L58 34 L54 66 H46 L42 34 Z M38 66 H62 M50 66 V82 M30 40 Q50 22 70 40",
};

export const CLASS_BLURB: Record<string, string> = {
  Any: "Every weapon type stays visible while you level.",
  Warrior: "Heavy maces and shields: slow, crushing blows that break armour.",
  Mercenary: "Crossbows and shields: precise bolts and grenades from range.",
  Ranger: "Bows and quivers: fast, agile archery from a distance.",
  Huntress: "Spears and bucklers: thrust up close or throw from afar.",
  Monk: "Quarterstaves: quick strikes, combos and evasion.",
  Witch: "Wands, sceptres and foci: minions, curses and chaos.",
  Sorceress: "Staves, wands and foci: raw elemental spells.",
  Druid: "Talismans and staves: shapeshifting and the wild.",
  Duelist: "Swords and shields: fast blades, parries and duels.",
  Shadow: "Daggers and traps: stealth, ambushes and quick kills.",
};
