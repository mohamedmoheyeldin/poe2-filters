/**
 * Export and import: the .filter file, one filter's settings and changes (.json), and a backup of
 * everything the editor keeps in this browser (all filters, followed filters, saved versions and
 * editor preferences) to move to another browser or computer. An old publisher key (publishing was
 * retired on 2026-12-10) is never put in a backup.
 */
import { download, h, modal, toast } from "./dom";
import { library, S, snapshot, type Doc } from "./state";

const PREFIX = "poe2f.";
const NEVER = new Set(["poe2f.publisher"]);
const LIBRARY = "poe2f.editor.library";
const CURRENT = "poe2f.editor.current";

export const BACKUP_KIND = "poe2filters-backup";
export const FILTER_KIND = "poe2filters-filter";

export interface Backup {
  kind: typeof BACKUP_KIND;
  v: 1;
  exported_at: string;
  /** Every poe2f.* key except the publisher key, as stored (strings). */
  data: Record<string, string>;
}

const safeName = (s: string) => s.replace(/[^\w .()-]/g, "_").trim() || "filter";
const today = () => new Date().toISOString().slice(0, 10);

export const filterFileName = () => `${safeName(S.doc.name)}.filter`;

/** The finished .filter file, as the game reads it. */
export function exportFilterFile(): void {
  snapshot("Downloaded");
  download(filterFileName(), S.out.text);
  toast(`Downloaded ${filterFileName()}. Put it in Documents › My Games › Path of Exile 2`);
}

/** This filter's settings and changes: opens again in any browser through Import. */
export function exportFilterSettings(): void {
  const doc: Partial<Doc> = { name: S.doc.name, recipe: S.doc.recipe, follows: S.doc.follows, forkOf: S.doc.forkOf };
  const body = { kind: FILTER_KIND, v: 1, exported_at: new Date().toISOString(), ...doc };
  download(`${safeName(S.doc.name)}.poe2filters.json`, JSON.stringify(body, null, 2), "application/json");
  toast("Exported this filter's settings and changes");
}

export function makeBackup(): Backup {
  const data: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith(PREFIX) || NEVER.has(k)) continue;
    const v = localStorage.getItem(k);
    if (v !== null) data[k] = v;
  }
  return { kind: BACKUP_KIND, v: 1, exported_at: new Date().toISOString(), data };
}

/** Everything in this browser: every filter, followed filters, saved versions, editor preferences. */
export function exportBackup(): void {
  const b = makeBackup();
  const n = Object.keys(parseJson<Record<string, unknown>>(b.data[LIBRARY]) ?? {}).length;
  download(`poe2filters-backup-${today()}.json`, JSON.stringify(b, null, 2), "application/json");
  toast(`Backup saved: ${n} filter${n === 1 ? "" : "s"} and your editor settings`);
}

function parseJson<T>(s: string | undefined | null): T | null {
  try {
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

export function isBackup(x: unknown): x is Backup {
  const b = x as Backup;
  return !!b && b.kind === BACKUP_KIND && typeof b.data === "object" && b.data !== null;
}

/** Shows what a backup holds and restores it after a yes. Filters are added, never deleted. */
export function restoreBackup(b: Backup): void {
  const incoming = parseJson<Record<string, Doc & { updated: number }>>(b.data[LIBRARY]) ?? {};
  const mine = library();
  const list = Object.values(incoming);
  const fresh = list.filter((d) => !mine[d.id]).length;
  const newer = list.filter((d) => mine[d.id] && (d.updated ?? 0) > (mine[d.id].updated ?? 0)).length;
  const when = new Date(b.exported_at);
  const m = modal("Restore a backup", h("div", { class: "stack" },
    h("p", { text: `Backup from ${Number.isNaN(+when) ? "an earlier visit" : when.toLocaleString()}: ${list.length} filter${list.length === 1 ? "" : "s"}.` }),
    h("ul", { class: "io-facts" },
      h("li", { text: `${fresh} new filter${fresh === 1 ? "" : "s"} will be added.` }),
      h("li", { text: `${newer} filter${newer === 1 ? "" : "s"} you already have will be updated to the newer copy in the backup.` }),
      h("li", { text: "Filters that are only in this browser stay as they are." }),
      h("li", { text: "Followed filters, saved versions and editor preferences come back too." })),
    h("p", { class: "muted", text: "The page reloads when it's done." })),
    [h("button", { class: "primary", text: "Restore", onclick: () => {
      try {
        applyBackup(b, incoming, mine);
      } catch {
        toast("This browser's storage is full: the backup couldn't be restored", true);
        return;
      }
      m.close();
      location.reload();
    } })]);
}

function applyBackup(b: Backup, incoming: Record<string, Doc & { updated: number }>, mine: Record<string, Doc & { updated: number }>): void {
  const merged = { ...mine };
  for (const d of Object.values(incoming)) {
    if (!d?.id || !d.recipe?.base) continue;
    if (!merged[d.id] || (d.updated ?? 0) > (merged[d.id].updated ?? 0)) merged[d.id] = d;
  }
  for (const [k, v] of Object.entries(b.data)) {
    if (!k.startsWith(PREFIX) || NEVER.has(k) || k === LIBRARY || k === CURRENT || typeof v !== "string") continue;
    localStorage.setItem(k, v);
  }
  localStorage.setItem(LIBRARY, JSON.stringify(merged));
  // Open the filter that was open when the backup was made.
  const cur = parseJson<Doc>(b.data[CURRENT]);
  if (cur?.id && merged[cur.id]) localStorage.setItem(CURRENT, JSON.stringify(merged[cur.id]));
}

/** Picks a .json backup file and restores it. */
export function pickBackup(): void {
  const input = h("input", { type: "file", accept: ".json,application/json", class: "hidden-file" });
  input.addEventListener("change", async () => {
    const f = input.files?.[0];
    input.remove();
    if (!f) return;
    const data = parseJson<unknown>(await f.text());
    if (isBackup(data)) restoreBackup(data);
    else toast("That file isn't a PoE2 Filters backup. To open one filter, use Import › Open a filter.", true);
  });
  document.body.append(input);
  input.click();
}
