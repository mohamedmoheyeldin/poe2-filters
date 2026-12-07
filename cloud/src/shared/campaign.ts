/**
 * Permanent campaign rewards (passive points, resistances, spirit, life and one-time choices), for the
 * /campaign checklist. Compiled from a guide and a guide guides for the Early Access
 * campaign (Acts 1–4 and the three Interludes), December 2026. Where the guides disagree on an amount,
 * the reward says what it is without a number. Acts 5 and 6 arrive with 1.0 on 11 December 2026:
 * add them here once they're confirmed in game.
 */
export type RewardKind = "points" | "resist" | "spirit" | "life" | "choice" | "other";

export interface CampaignReward {
  id: string;
  act: string;
  area: string;
  how: string;
  reward: string;
  kind: RewardKind;
  /** Weapon set passive points this gives. */
  points?: number;
}

export const CAMPAIGN: CampaignReward[] = [
  { id: "a1-beira", act: "Act 1", area: "Clearfell", how: "Kill Beira of the Rotten Pack (optional boss)", reward: "+10% Cold Resistance", kind: "resist" },
  { id: "a1-crowbell", act: "Act 1", area: "Hunting Grounds", how: "Kill The Crowbell (optional boss)", reward: "2 weapon set passive points", kind: "points", points: 2 },
  { id: "a1-king", act: "Act 1", area: "Freythorn", how: "Complete the rituals and kill The King in the Mists", reward: "+30 Spirit", kind: "spirit" },
  { id: "a1-lute", act: "Act 1", area: "Ogham Farmlands", how: "Bring Una's Lute back to Una", reward: "2 weapon set passive points", kind: "points", points: 2 },
  { id: "a1-candlemass", act: "Act 1", area: "Ogham Manor", how: "Kill Candlemass, the Living Rite (optional boss)", reward: "+20 maximum Life", kind: "life" },
  { id: "a2-kabala", act: "Act 2", area: "Keth", how: "Kill Kabala, Constrictor Queen (optional boss)", reward: "2 weapon set passive points", kind: "points", points: 2 },
  { id: "a2-relics", act: "Act 2", area: "Valley of the Titans", how: "Place the Kabala Clan and Sun Clan relics at the altar", reward: "Choose a charm or flask bonus (change it later at the altar)", kind: "choice" },
  { id: "a2-letter", act: "Act 2", area: "Deshar", how: "Deliver the Final Letter to Shambrin", reward: "2 weapon set passive points", kind: "points", points: 2 },
  { id: "a2-garukhan", act: "Act 2", area: "The Spires of Deshar", how: "Find and use the Sisters of Garukhan shrine", reward: "+10% Lightning Resistance", kind: "resist" },
  { id: "a3-silverfist", act: "Act 3", area: "Jungle Ruins", how: "Kill Mighty Silverfist (optional boss)", reward: "2 weapon set passive points", kind: "points", points: 2 },
  { id: "a3-ignagduk", act: "Act 3", area: "The Azak Bog", how: "Kill Ignagduk, the Bog Witch (optional boss)", reward: "Spirit", kind: "spirit" },
  { id: "a3-venom", act: "Act 3", area: "The Venom Crypts", how: "Bring the Venom Vial to Servi", reward: "Choose one of three permanent bonuses", kind: "choice" },
  { id: "a3-blackjaw", act: "Act 3", area: "Jiquani's Machinarium", how: "Kill Blackjaw, the Remnant (open the room with a Small Soul Core)", reward: "+10% Fire Resistance", kind: "resist" },
  { id: "a3-heart", act: "Act 3", area: "Aggorat", how: "Sacrifice the Sacrificial Heart at the altar", reward: "2 weapon set passive points", kind: "points", points: 2 },
  { id: "a4-beast", act: "Act 4", area: "Isle of Kin", how: "Kill the Blind Beast", reward: "2 weapon set passive points", kind: "points", points: 2 },
  { id: "a4-tattoo", act: "Act 4", area: "Halls of the Dead", how: "Finish the Trial of Ngakanu", reward: "Choose a tattoo: attributes or a resistance", kind: "choice" },
  { id: "a4-hinekora-hall", act: "Act 4", area: "Eye of Hinekora", how: "Pay your respects in the Silent Hall", reward: "+5% maximum Mana", kind: "other" },
  { id: "a4-ancestors", act: "Act 4", area: "Trail of the Ancestors", how: "Complete the trial and speak to Hinekora", reward: "2 weapon set passive points", kind: "points", points: 2 },
  { id: "a4-justice", act: "Act 4", area: "Abandoned Prison", how: "Ask the Goddess of Justice", reward: "Choose life or mana flask recovery", kind: "choice" },
  { id: "a4-fin", act: "Act 4", area: "Ngakanu", how: "Use the Shark Fin (or on the Karui ship in Kingsmarch)", reward: "Choose a defence bonus", kind: "choice" },
  { id: "i1-oswin", act: "Interlude 1", area: "Wolvenhold", how: "Kill Oswin, the Dread Warden", reward: "2 weapon set passive points", kind: "points", points: 2 },
  { id: "i2-molten", act: "Interlude 2", area: "Skullmaw Stairway", how: "Take the Molten One's Gift", reward: "+5% maximum Life", kind: "life" },
  { id: "i2-risu", act: "Interlude 2", area: "Khari Crossing", how: "Slay the Worm and the Scorpion, then speak to Risu", reward: "2 weapon set passive points", kind: "points", points: 2 },
  { id: "i2-qimah", act: "Interlude 2", area: "Qimah", how: "Choose a blessing (change it later by coming back)", reward: "Choose one: resistances, attributes, cooldowns, presence, defences, speed or experience", kind: "choice" },
  { id: "i3-lythara", act: "Interlude 3", area: "Kriar Village", how: "Defeat Lythara", reward: "Spirit", kind: "spirit" },
  { id: "i3-yeti", act: "Interlude 3", area: "Howling Caves", how: "Kill the Yeti", reward: "2 weapon set passive points", kind: "points", points: 2 },
  { id: "i3-siege", act: "Interlude 3", area: "Siege of Oriath", how: "Complete the Interlude", reward: "2 weapon set passive points", kind: "points", points: 2 },
];

export const ACTS = [...new Set(CAMPAIGN.map((r) => r.act))];
