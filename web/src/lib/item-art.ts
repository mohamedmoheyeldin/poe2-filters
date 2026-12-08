/**
 * Item art for the website only: GGG's own item images, hotlinked from their CDN (web.poecdn.com)
 * by the paths GGG's own trade data lists (GET /api/icons). Never copied or hosted here. Display only: a
 * .filter can't carry images, so nothing in the game changes. Item art © Grinding Gear Games.
 */
import { useEffect, useState } from "react";
import { publicFetch } from "@/lib/site-info";

type Art = { host: string; items: Record<string, string> };
let art: Promise<Art | null> | null = null;
let ready: Art | null = null;
export const loadArt = () =>
  (art ??= publicFetch("/api/icons")
    .then((r) => (r.ok ? r.json() : null))
    .then((j: Art | null) => (ready = j && j.host === "https://web.poecdn.com" && j.items ? j : null))
    .catch(() => null));

/** The image URL for an item name ("3x Chaos Orb" and "2,450 Gold" too), or null. */
export function artUrl(name: string): string | null {
  if (!ready) return null;
  const n = name.replace(/^\d+x /, "");
  const path = ready.items[n] ?? (/ Gold$/.test(n) ? ready.items.Gold : undefined);
  return path ? ready.host + path : null;
}

/** Re-renders once the art list has loaded. */
export function useArt(): boolean {
  const [ok, setOk] = useState(!!ready);
  useEffect(() => { if (!ok) void loadArt().then((a) => a && setOk(true)); }, [ok]);
  return ok;
}
