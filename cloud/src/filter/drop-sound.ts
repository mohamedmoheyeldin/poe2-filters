/** Which alert sounds a whole drop plays (New drop in the previews). No browser APIs here. */

/** How many different alerts one drop plays, and the gap between them (ms). */
export const DROP_SOUNDS_MAX = 6;
export const DROP_SOUND_GAP = 220;

/**
 * The alerts to play for a whole drop, in drop order: each alert sound once (at its loudest), not
 * for hidden items or items with no sound, and no more than DROP_SOUNDS_MAX so a big pile stays
 * a short run of chimes instead of noise.
 */
export function dropAlerts(looks: { hide?: boolean; sound?: { id: string; vol?: number; file?: string } | null }[]): { id: string; vol: number }[] {
  const out = new Map<string, { id: string; vol: number }>();
  for (const l of looks) {
    if (l.hide || !l.sound || l.sound.file) continue;
    const vol = l.sound.vol ?? 300;
    const seen = out.get(l.sound.id);
    if (seen) seen.vol = Math.max(seen.vol, vol);
    else out.set(l.sound.id, { id: l.sound.id, vol });
  }
  return [...out.values()].slice(0, DROP_SOUNDS_MAX);
}
