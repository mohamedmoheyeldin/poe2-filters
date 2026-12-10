# Class and ascendancy profiles (research 1F)

The data itself lives in `data/adaptive/pack.json` (proprietary). This page explains how it was chosen.

- **Attributes → armor.** Str = Armour, Dex = Evasion, Int = Energy Shield. A class keeps every armor piece that
  has at least one of its defenses (so a Dex/Int Shadow keeps Evasion, ES and Evasion/ES pieces, and also
  Armour/Evasion and Armour/ES hybrids because they carry one of its defenses). Only pieces with **none** of its
  defenses are "off-attribute". Written in the filter as `BaseX == 0` for each of the class's defenses.
- **Weapons → gentle.** Any class can use any weapon in PoE2, so weapon types are only dimmed (Light and up) and
  only normal items are hidden at the top step. Each class lists its usual weapons (confidence high where the class
  is built around them: Ranger bows, Mercenary crossbows, Monk quarterstaves, Huntress spears, Duelist swords,
  Shadow daggers; medium for casters, who use wands/staves/sceptres/foci).
- **Ascendancy → tighter.** After the log shows an ascendancy, the class strength cap rises (pre-ascendancy Light,
  after Medium, endgame High). A few ascendancies change the profile: Gemling Legionnaire (uses all attributes:
  armor layer off, confidence low), Smith of Kitava/Titan/Warbringer (Str), Blood Mage/Infernalist/Lich (Int),
  Invoker/Acolyte of Chayula (Dex/Int, quarterstaff), Amazon/Ritualist/Spirit Walker (Dex, spears/bows),
  Deadeye/Pathfinder (Dex, bows), Oracle/Shaman (Str/Int, talismans/staves), Knight/Master-at-Arms (Str/Dex,
  swords/shields), Assassin/Infiltrator (Dex/Int, daggers/traps).
- **Confidence.** Each profile carries `confidence` high/medium/low. Low confidence caps Class Awareness at Light.
