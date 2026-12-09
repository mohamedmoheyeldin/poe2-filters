/** Which alert sounds a whole drop plays (Random loot in the previews). No browser APIs here. */

/** How many different alerts one drop plays, and the gap between them (ms). */
export const DROP_SOUNDS_MAX = 6;
export const DROP_SOUND_GAP = 220;

/**
 * The alerts to play for a whole drop, in drop order: each alert sound once (at its loudest), not
 * for hidden items or items with no sound, and no more than DROP_SOUNDS_MAX so a big pile stays
 * a short run of chimes instead of noise.
 */
export function dropAlerts(looks: { hide?: boolean; sound?: { id: string; vol?: number; file?: string } | null }[]): { id: string; vol: number; file?: string }[] {
  const out = new Map<string, { id: string; vol: number; file?: string }>();
  for (const l of looks) {
    // A player's own file can't be played here; our library's files can (sound.ts playSound).
    if (l.hide || !l.sound || (l.sound.file && !/^p2f-/.test(l.sound.file))) continue;
    const vol = l.sound.vol ?? 300;
    const key = l.sound.file ?? l.sound.id;
    const seen = out.get(key);
    if (seen) seen.vol = Math.max(seen.vol, vol);
    else out.set(key, { id: l.sound.id, vol, ...(l.sound.file ? { file: l.sound.file } : {}) });
  }
  return [...out.values()].slice(0, DROP_SOUNDS_MAX);
}
