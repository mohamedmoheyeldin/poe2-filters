/**
 * Decide what to do for each selected filter (spec §6.2.3). Pure: no I/O, so every branch
 * is unit-tested.
 *
 * - stored ID on the account          -> update (only if content or name changed, else skip)
 * - stored ID gone (user deleted it)  -> create (and store the new ID)
 * - no ID, same filter_name exists    -> adopt that filter, then update it
 * - otherwise                         -> create
 * - a create that would pass the account's filter cap -> "cap" error instead of a call
 */
import type { CatalogEntry } from "../github/catalog";
import type { AccountFilter } from "../ggg/filters";

export interface SelectionRow {
  filter_key: string;
  display_name: string;
  ggg_filter_id: string | null;
  uploaded_sha: string | null; // blob hash of the content last uploaded
}

export type Action =
  | { kind: "skip"; key: string }
  | { kind: "update"; key: string; id: string; rename?: string }
  | { kind: "adopt"; key: string; id: string }
  | { kind: "create"; key: string; recreate: boolean }
  | { kind: "cap"; key: string }
  | { kind: "gone"; key: string }; // filter no longer in NeverSink's repo

const isPoe2 = (f: AccountFilter) => (f.realm ?? "poe2") === "poe2";

export function plan(
  selections: SelectionRow[],
  account: AccountFilter[],
  catalog: Map<string, CatalogEntry>,
  cap: number,
): Action[] {
  const onAccount = new Map(account.map((f) => [f.id, f]));
  // IDs other selections already own can't be adopted by a second selection.
  const claimed = new Set(selections.map((s) => s.ggg_filter_id).filter((id): id is string => !!id && onAccount.has(id)));
  let count = account.length;
  const actions: Action[] = [];

  for (const s of selections) {
    const entry = catalog.get(s.filter_key);
    if (!entry) {
      actions.push({ kind: "gone", key: s.filter_key });
      continue;
    }
    if (s.ggg_filter_id && onAccount.has(s.ggg_filter_id)) {
      const current = onAccount.get(s.ggg_filter_id)!;
      const rename = current.filter_name !== s.display_name ? s.display_name : undefined;
      if (s.uploaded_sha === entry.blob && !rename) actions.push({ kind: "skip", key: s.filter_key });
      else actions.push({ kind: "update", key: s.filter_key, id: s.ggg_filter_id, rename });
      continue;
    }
    {
      // Reuse a PoE2 filter with the same name instead of making a second one (also when our
      // old one was deleted and the player made one with that name). Never a PoE1 filter.
      const same = account.find((f) => f.filter_name === s.display_name && isPoe2(f) && !claimed.has(f.id));
      if (same) {
        claimed.add(same.id);
        actions.push({ kind: "adopt", key: s.filter_key, id: same.id });
        continue;
      }
    }
    if (count >= cap) {
      actions.push({ kind: "cap", key: s.filter_key });
      continue;
    }
    count++;
    actions.push({ kind: "create", key: s.filter_key, recreate: !!s.ggg_filter_id });
  }
  return actions;
}
