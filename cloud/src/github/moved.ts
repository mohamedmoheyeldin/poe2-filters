/**
 * "What moved": items NeverSink put in a different tier between two releases of the same filter
 * (from the BaseType lists of its tagged rules). Pure; the route reads the two files from R2.
 */
import { parse } from "../filter/parse";
import { itemTiers, tierLists } from "../filter/recipe";

export interface Move {
  type: string;
  item: string;
  /** null: the item is new in this release. */
  from: string | null;
  /** null: the item was taken out of every tier. */
  to: string | null;
}

export function tierMoves(oldText: string, newText: string): Move[] {
  const before = tierLists(parse(oldText));
  const after = tierLists(parse(newText));
  const out: Move[] = [];
  for (const type of new Set([...before.keys(), ...after.keys()])) {
    const a = itemTiers(before.get(type) ?? []);
    const b = itemTiers(after.get(type) ?? []);
    for (const [item, to] of b) if (a.get(item) !== to) out.push({ type, item, from: a.get(item) ?? null, to });
    for (const [item, from] of a) if (!b.has(item)) out.push({ type, item, from, to: null });
  }
  return out.sort((x, y) => x.type.localeCompare(y.type) || x.item.localeCompare(y.item));
}
