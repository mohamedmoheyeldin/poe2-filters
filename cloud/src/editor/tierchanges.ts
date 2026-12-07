/**
 * "Changed tier since your last visit": the editor keeps a small snapshot of which tier each
 * item is in (NeverSink's tiers plus today's prices, without the player's own moves). On the
 * next visit it lists what moved, up or down, so price swings and NeverSink updates are visible.
 */
import { tierLists } from "../filter/recipe";
import { typeTitles } from "../filter/summary";
import { RANKS, RANK_INFO, rankOfTier } from "./ranks";
import { S } from "./state";

const SNAP = "poe2f.tierSnapshot2";
const CHANGES = "poe2f.tierChanges";
/** A visit counts as new after this long. */
const NEW_VISIT_MS = 30 * 60 * 1000;

export interface TierChange { item: string; type: string; section: string; from: string; to: string; dir: 1 | -1 | 0 }
interface Snap { at: number; base: string; map: Record<string, string> }
export interface Changes { since: number; at: number; base: string; list: TierChange[] }

const read = <T>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? "null") as T | null; } catch { return null; } };

/** Item -> "type|rank", for the tier that decides it (its first tier). */
function current(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [type, tiers] of tierLists(S.baseNodes)) {
    if (type === "custom") continue;
    for (const t of tiers) for (const item of t.items) if (!(item in map)) map[item] = `${type}|${rankOfTier(t)}`;
  }
  return map;
}

/** Compare with the last visit's snapshot, keep the differences, then save today's snapshot. */
export function trackTierChanges(): void {
  if (!S.baseNodes.length) return;
  const base = S.baseKey;
  const now = Date.now();
  const map = current();
  const snap = read<Snap>(SNAP);
  const save = () => localStorage.setItem(SNAP, JSON.stringify({ at: now, base, map } satisfies Snap));
  if (!snap || snap.base !== base) return save();
  if (now - snap.at < NEW_VISIT_MS) return;
  const titles = typeTitles(S.baseNodes);
  const list: TierChange[] = [];
  for (const [item, was] of Object.entries(snap.map)) {
    const is = map[item];
    if (!is || is === was) continue;
    const [type, to] = is.split("|") as [string, (typeof RANKS)[number]];
    const [oldType, from] = was.split("|") as [string, (typeof RANKS)[number]];
    if (!RANK_INFO[to] || !RANK_INFO[from] || (to === from && oldType === type)) continue;
    if (to === from) continue; // Same rank in another list: nothing a player would notice.
    const dir = Math.sign(RANKS.indexOf(from) - RANKS.indexOf(to)) as 1 | -1 | 0;
    list.push({ item, type, section: titles.get(type) ?? type, from: RANK_INFO[from].name, to: RANK_INFO[to].name, dir });
  }
  list.sort((a, b) => a.section.localeCompare(b.section) || b.dir - a.dir || a.item.localeCompare(b.item));
  if (list.length) localStorage.setItem(CHANGES, JSON.stringify({ since: snap.at, at: now, base, list } satisfies Changes));
  save();
}

/** The latest list of changes for this base filter, if any. */
export function tierChanges(): Changes | null {
  const c = read<Changes>(CHANGES);
  return c && c.base === S.baseKey && c.list.length ? c : null;
}

export function dismissTierChanges(): void {
  localStorage.removeItem(CHANGES);
}

export const when = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
