/**
 * poe2filters.com's own sound library: original alert sounds we make ourselves (synthesized by
 * design/sounds/make-sounds.py, no samples from anyone else), free to use with any filter.
 *
 * How a filter uses them: every alert writes the game's own alert first and our file after it,
 * as CustomAlertSoundOptional. The game plays our file when it sits next to the filter (the
 * desktop app puts it there; on the website it's one zip), and the game's alert when it doesn't
 * (consoles, or a player without the pack). So no filter ever breaks or goes silent.
 *
 * Files are flat, next to the filter: "p2f-<pack>-<slot>.mp3", plus "-2", "-3" for variations
 * (the game picks one at random each drop). Served for previews at /sounds/<file>.
 *
 * Pure: no DOM, shared by the Worker, the editor and the website.
 */

/** What a sound is for: the best drops, great, good, or one kind of drop. */
export const SOUND_SLOTS = ["jackpot", "great", "good", "currency", "unique", "map", "fragment", "gem", "unknown"] as const;
export type SoundSlot = (typeof SOUND_SLOTS)[number];

export const SLOT_NAMES: Record<SoundSlot, string> = {
  jackpot: "Best drops (rank S)", great: "Great drops (rank A)", good: "Good drops (rank B)", currency: "Currency", unique: "Uniques",
  map: "Waystones", fragment: "Fragments", gem: "Gems", unknown: "New and unknown items",
};

export interface SoundLibraryPack {
  id: string;
  name: string;
  /** One line for pickers. */
  text: string;
  /** Mood words, for pickers. */
  mood: string;
  /** How many variations a slot has (1 when not listed): the game picks one at random. */
  variations?: Partial<Record<SoundSlot, number>>;
}

/** Our own packs. Order: how pickers list them. */
export const SOUND_LIBRARY: SoundLibraryPack[] = [
  { id: "forge", name: "Forge Bells", mood: "Warm · metallic", text: "Anvil strikes and warm bells: a ringing hammer for the best drops, softer chimes below. The Emberforge sound." },
  { id: "glacier", name: "Glacier Chimes", mood: "Bright · glassy", text: "Clear, glassy chimes like ice on crystal. Easy to hear over a fight without being harsh. The Frostbound sound." },
  { id: "starfall", name: "Starfall", mood: "Sparkling · rising", text: "Shimmering, rising sparkles: the best drops sound like a falling star landing next to you." },
  { id: "herald", name: "Herald Horns", mood: "Bold · regal", text: "Short brass calls: a full fanfare for the best drops, a single horn for good ones." },
  { id: "tide", name: "Tidecaller", mood: "Flowing · deep", text: "Swells and water-drop pings that rise with the value of the drop." },
  { id: "resonance", name: "Resonance", mood: "Deep · singing", text: "Singing bowls and deep resonant tones, with three versions of the best-drop sounds so they never get stale.", variations: { jackpot: 3, great: 3, unique: 2, currency: 2 } },
  { id: "crystal", name: "Crystal Cave", mood: "Magical · airy", text: "Airy, magical bell tones with a soft echo, like sounds in a cave of crystals." },
  { id: "coin", name: "Coin Rush", mood: "Playful · retro", text: "Bright retro coin and power-up blips. Impossible to mistake for anything in the game." },
  { id: "drums", name: "War Drums", mood: "Loud · heavy", text: "Low drum hits and a gong for the best drops. Made to cut through the loudest fights." },
  { id: "hush", name: "Hush", mood: "Soft · calm", text: "Soft, muted wooden tones at a gentle volume, for long sessions and late nights." },
];

export const libraryById = (id: string | undefined) => (id ? SOUND_LIBRARY.find((p) => p.id === id) : undefined);

/** The file names (one per variation) for a pack's slot, joined the way the game reads them. */
export function libraryFile(pack: string, slot: SoundSlot): string {
  const n = libraryById(pack)?.variations?.[slot] ?? 1;
  return Array.from({ length: n }, (_, i) => `p2f-${pack}-${slot}${i ? `-${i + 1}` : ""}.mp3`).join(";");
}

/** Every file a pack has, for downloads and the desktop app. */
export function libraryFiles(pack: string): string[] {
  return SOUND_SLOTS.flatMap((s) => libraryFile(pack, s).split(";"));
}

/** The slot a drop of this kind and rank plays: kinds with their own sound beat the rank's. */
export function slotFor(group: string, rank: "S" | "A" | "B"): SoundSlot {
  if (group === "unknown") return "unknown";
  if (rank === "S") return "jackpot";
  if ((SOUND_SLOTS as readonly string[]).includes(group)) return group as SoundSlot;
  return rank === "A" ? "great" : "good";
}

/** Where the website serves a file for previews. */
export const soundUrl = (file: string) => `/sounds/${file}`;
