/**
 * Item art for the website only: GGG's own item pictures, listed by GGG's public trade data
 * (www.pathofexile.com/api/trade2/data/static: currency, fragments, runes, essences, omens, soul
 * cores and other stackable items, each with its image path on web.poecdn.com). The Worker reads
 * the list at most once a day and stores only the paths; pages hotlink the images from GGG's CDN
 * (never copied or hosted here). Display only: a .filter can't carry images, so nothing in the
 * game changes. Items GGG doesn't list (uniques, bases) use our own drawn icons.
 * Nothing here comes from a third-party site (Eldin, 2026-12-07).
 */
import { getMeta, setMeta } from "../db/meta";
import { nowSec, type Deps, type Env } from "../types";
import { log } from "../util/log";

export const STATIC_URL = "https://www.pathofexile.com/api/trade2/data/static";
export const ICONS_KEY = "art/icons.json";
export const ICON_HOST = "https://web.poecdn.com";
/** The old price pipeline's picture list, removed on the first run (prices themselves are kept: prices/ninja.ts). */
const OLD_KEYS = ["prices/icons.json"];
const UA = "poe2filters.com loot filters (+https://poe2filters.com/contact)";
const DAY = 86400;

/** A GGG CDN image path, from a relative "/gen/image/..." or a full web.poecdn.com URL. */
export function iconPath(x: unknown): string | null {
  if (typeof x !== "string") return null;
  const p = x.startsWith(`${ICON_HOST}/`) ? x.slice(ICON_HOST.length) : x;
  return /^\/gen\/image\/[\w\-=/.,%]+$/.test(p) && p.length < 600 ? p : null;
}

interface StaticData {
  result?: { id?: string; label?: string; entries?: { id?: string; text?: string; image?: string }[] }[];
}

/** Item name -> image path, from GGG's trade data. */
export function parseStatic(data: StaticData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const group of data.result ?? []) {
    for (const e of group.entries ?? []) {
      const path = iconPath(e.image);
      if (typeof e.text === "string" && e.text && e.text.length < 120 && path && !out[e.text]) out[e.text] = path;
    }
  }
  return out;
}

/** Reads GGG's item list once a day and stores the art paths. True when it stored new ones. */
export async function refreshIcons(env: Env, deps: Deps, force = false): Promise<boolean> {
  const now = nowSec(deps);
  const last = Number((await getMeta(env, "icons_checked_at")) ?? 0);
  if (!force && now - last < DAY) return false;
  await setMeta(env, "icons_checked_at", String(now));
  await Promise.all(OLD_KEYS.map((k) => env.FILTERS.delete(k))).catch(() => {});
  try {
    const res = await deps.fetch(STATIC_URL, { headers: { "user-agent": UA, accept: "application/json" } });
    if (!res.ok) throw new Error(`pathofexile.com ${res.status}`);
    const found = parseStatic((await res.json()) as StaticData);
    if (Object.keys(found).length < 10) throw new Error(`only ${Object.keys(found).length} item pictures listed`);
    // Art rarely changes: keep pictures for items that leave the list.
    const all = { ...((await itemIcons(env)) ?? {}), ...found };
    await env.FILTERS.put(ICONS_KEY, JSON.stringify(all), { httpMetadata: { contentType: "application/json" } });
    return true;
  } catch (e) {
    // The website falls back to our drawn icons.
    log("icons_failed", { error: String(e) });
    return false;
  }
}

/** Stored item art paths (name -> /gen/image/... on web.poecdn.com). */
export async function itemIcons(env: Env): Promise<Record<string, string> | null> {
  const obj = await env.FILTERS.get(ICONS_KEY);
  if (!obj) return null;
  try {
    const raw = (await obj.json()) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) { const p = iconPath(v); if (p) out[k] = p; }
    return out;
  } catch {
    return null;
  }
}
