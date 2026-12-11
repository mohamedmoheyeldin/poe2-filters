/**
 * Opening one of the site's filters in the editor as the player's own copy (the "Customize in
 * the editor" button on a filter page: /editor#fork=<id>).
 * (The galleries of players' filters and skins, following and publishing were retired on
 * 2026-12-10: docs/RETIRED-PUBLISHING.md.)
 */
import type { Recipe } from "../../filter/recipe";
import { toast } from "../dom";
import { api, newId } from "../state";
import { openDoc } from "./start";

interface Detail { id: string; name: string; recipe: Recipe | null }

/** Editor opened with #fork=<id> (from a filter page): a copy of that filter to customize. */
export async function openFork(id: string): Promise<boolean> {
  try {
    const s = await api<Detail>(`/api/filters/${encodeURIComponent(id)}`);
    document.querySelectorAll(".modal-wrap").forEach((m) => m.remove());
    if (!s.recipe) throw new Error("This filter can be downloaded but not customized here.");
    openDoc({ id: newId(), name: `${s.name}`.replace(/[^\x20-\x7E]/g, "").slice(0, 64) || "My filter", recipe: s.recipe, forkOf: s.id });
    toast(`Opened “${s.name}” as your own copy`);
    return true;
  } catch (e) {
    toast((e as Error).message, true);
    return false;
  }
}
