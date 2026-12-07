/**
 * The preview at the top of /filters: the player's own filter from the editor (with its unsaved
 * changes and how up to date it is), or any filter from the list, drawn in its own look or in a
 * look picked here. The same look then shows on every card and is used for downloads.
 */
import { useEffect, useMemo, useState } from "react";
import { Download01, Edit05, LinkExternal01 } from "@untitledui/icons";
import { STRICTNESS, STRICTNESS_NAMES } from "@shared/lists";
import type { Recipe } from "@filter/recipe";
import { DEFAULT_TEMPLATE, FAMILIES, NEVERSINK_LOOK, TEMPLATES, templateById } from "@filter/template";
import { Button } from "@/components/base/buttons/button";
import type { FilterCardData } from "@/components/poe2/community";
import type { PreviewItem } from "@/components/poe2/loot-preview";
import { FilterPreview, PreviewChoice, StageChoice, stageArea, useDrop } from "@/components/poe2/preview-panel";
import { Picker, type PickOption } from "@/components/poe2/search-panel";
import { api, filterHref } from "@/lib/api";
import { buildFilter, changeCount, fileName, lookName, saveFile, withLook } from "@/lib/filter-build";

const FAMILY_NAME = Object.fromEntries(FAMILIES.map((f) => [f.id, f.name]));
/** Every look, grouped by family (read from template.ts, so new looks show up by themselves). */
export const LOOK_OPTIONS: PickOption[] = [
  ...TEMPLATES.map((t) => ({ value: t.id, label: t.name, group: FAMILY_NAME[t.family] ?? t.family, hint: t.tags.slice(0, 2).join(", "), swatch: t.swatch })),
  { value: NEVERSINK_LOOK, label: "NeverSink's own look", group: "NeverSink" },
];

const STYLE_NAMES: Record<string, string> = { NORMAL: "Normal", DARKMODE: "Dark Mode", CUSTOMSOUNDS: "Custom Sounds" };
const baseName = (b: Recipe["base"]) => {
  const k = STRICTNESS[b.level];
  return `NeverSink ${k ? STRICTNESS_NAMES[k] : b.level}${b.style && b.style !== "NORMAL" ? ` (${STYLE_NAMES[b.style] ?? b.style})` : ""}`;
};
const when = (sec?: number | null) => (sec ? new Date(sec * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");

interface EditorDoc { id: string; name: string; recipe: Recipe; follows?: { id: string; version: string; name: string } }
function readEditor(): { doc: EditorDoc | null; updated?: number } {
  try {
    const doc = JSON.parse(localStorage.getItem("poe2f.editor.current") || "null") as EditorDoc | null;
    if (!doc?.recipe?.base) return { doc: null };
    const lib = JSON.parse(localStorage.getItem("poe2f.editor.library") || "{}") as Record<string, { updated?: number }>;
    return { doc, updated: lib[doc.id]?.updated };
  } catch { return { doc: null }; }
}
const vNewer = (a: string, b: string) => {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

type Catalog = { release?: { version: string | null; committed_at: number | null } };
type Detail = FilterCardData & { recipe: Recipe | null; version?: string; updatedAt?: number };
const details = new Map<string, Promise<Detail>>();
const detail = (id: string) => { let p = details.get(id); if (!p) { p = api<Detail>(`/api/filters/${id}`); p.catch(() => details.delete(id)); details.set(id, p); } return p; };

/** Download a filter in the look picked on the page (counted like a normal download). */
export async function downloadInLook(f: FilterCardData, skin: string): Promise<void> {
  if (!skin || !f.look) { location.href = `/download/filter/${f.id}`; return; }
  const d = await detail(f.id);
  if (!d.recipe) { location.href = `/download/filter/${f.id}`; return; }
  const name = `${f.name} (${lookName(skin)})`;
  saveFile(fileName(name), await buildFilter(withLook(d.recipe, f.source, skin), name));
  void fetch(`/download/filter/${f.id}`, { credentials: "same-origin" }).catch(() => {});
}

export function FiltersPreview({ picked, onPick, skin, onSkin }: { picked: FilterCardData | null; onPick: (f: FilterCardData | null) => void; skin: string; onSkin: (look: string) => void }) {
  const [{ doc, updated }] = useState(readEditor);
  const [stage, setStage] = useState("endgame");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [follow, setFollow] = useState<{ version: string } | null>(null);
  const [pickedRecipe, setPickedRecipe] = useState<Detail | null>(null);
  const [items, setItems] = useState<PreviewItem[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error" | "none">("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => { api<Catalog>("/api/catalog").then(setCatalog).catch(() => setCatalog(null)); }, []);
  useEffect(() => { if (doc?.follows) api<{ version: string }>(`/api/filters/${doc.follows.id}`).then(setFollow).catch(() => {}); }, [doc]);
  useEffect(() => {
    setPickedRecipe(null);
    if (picked) detail(picked.id).then(setPickedRecipe).catch(() => setState("error"));
  }, [picked?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // What's drawn: the picked filter, else the editor's filter, else NeverSink's Regular in our default look.
  const shown = useMemo((): { recipe: Recipe; source?: string; name: string } | null => {
    if (picked) return pickedRecipe?.recipe ? { recipe: pickedRecipe.recipe, source: picked.source, name: picked.name } : null;
    if (doc) return { recipe: doc.recipe, name: doc.name };
    return { recipe: { v: 1, base: { level: 2, style: "NORMAL" } }, name: "NeverSink Regular" };
  }, [picked, pickedRecipe, doc]);
  const recipe = shown ? withLook(shown.recipe, shown.source, skin) : null;

  const drop = useDrop();
  const [built, setBuilt] = useState<{ text: string; toItems: typeof import("@/lib/preview").previewFromText } | null>(null);
  useEffect(() => {
    if (picked && pickedRecipe && !pickedRecipe.recipe) { setState("none"); return; }
    if (!recipe) { setState("loading"); return; }
    let gone = false;
    setState("loading");
    Promise.all([buildFilter(recipe), import("@/lib/preview")])
      .then(([text, { previewFromText }]) => { if (!gone) setBuilt({ text, toItems: previewFromText }); })
      .catch(() => { if (!gone) setState("error"); });
    return () => { gone = true; };
  }, [JSON.stringify(recipe), picked && pickedRecipe]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (built) { setItems(built.toItems(built.text, stageArea(stage), drop.drop)); setState("ready"); } }, [built, stage, drop.drop]);

  const download = async () => {
    if (!shown || !recipe) return;
    setBusy(true);
    try {
      if (picked) await downloadInLook(picked, skin);
      else { const name = skin ? `${shown.name} (${lookName(skin)})` : shown.name; saveFile(fileName(name), await buildFilter(recipe, name)); }
    } finally { setBusy(false); }
  };

  const ownLook = shown ? lookName(shown.recipe.look?.id ?? (shown.source === "neversink" ? NEVERSINK_LOOK : DEFAULT_TEMPLATE)) : "";
  const release = catalog?.release;
  const facts: [string, string][] = [];
  if (picked) {
    facts.push(["Made by", picked.source === "neversink" ? "NeverSink" : picked.author]);
    if (pickedRecipe?.recipe) facts.push(["Based on", baseName(pickedRecipe.recipe.base)]);
    if (pickedRecipe?.recipe && picked.source !== "neversink") facts.push(["Changes", `${changeCount(pickedRecipe.recipe as Recipe & Record<string, unknown>)} on top of NeverSink's tiers`]);
    facts.push(["Look", skin && picked.look ? `${ownLook}, shown here in ${lookName(skin)}` : ownLook || "Its own (uploaded as a file)"]);
    if (pickedRecipe?.updatedAt) facts.push(["Updated", `${when(pickedRecipe.updatedAt)}${pickedRecipe.version ? `, version ${pickedRecipe.version}` : ""}`]);
  } else if (doc) {
    const n = changeCount(doc.recipe as Recipe & Record<string, unknown>);
    facts.push(["Based on", baseName(doc.recipe.base)]);
    facts.push(["Your changes", n ? `${n} change${n === 1 ? "" : "s"}, saved in this browser${updated ? ` (last edit ${when(updated)})` : ""}` : "None yet"]);
    facts.push(["Look", skin ? `${ownLook}, shown here in ${lookName(skin)}` : ownLook]);
    if (doc.follows) facts.push(["Follows", follow && vNewer(follow.version, String(doc.follows.version)) ? `${doc.follows.name}: version ${follow.version} is out, open the editor to update` : `${doc.follows.name}, up to date`]);
  }
  const status = release?.committed_at ? `Up to date: built on NeverSink's latest release${release.version ? ` (${release.version})` : ""} from ${when(release.committed_at)}` : "Up to date: built on NeverSink's latest release";

  const title = picked ? picked.name : doc ? `Your filter: ${doc.name}` : "No filter of your own yet";
  return (
    <div className="flex flex-col gap-4">
      <div className="fp-status">
        <div className="flex min-w-0 flex-col items-center gap-1">
          <p className="fp-kicker">{picked ? "Previewing from the list" : doc ? "Your filter in the editor" : "Make your own in the editor"}</p>
          <h3 className="font-display text-xl text-primary">{title}</h3>
          {!picked && !doc && <p className="text-md text-tertiary">Below is NeverSink's Regular filter in our default look. Pick a look to try, or press Preview on any filter in the list.</p>}
          {facts.length > 0 && (
            <dl className="fp-facts">
              {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          )}
          {(doc || picked?.look) && <p className="fp-ok" role="status">{status}</p>}
        </div>
        <div className="flex flex-wrap content-start justify-center gap-2">
          {picked ? <>
            <Button size="sm" iconLeading={Download01} isDisabled={busy} onClick={download}>{skin && picked.look ? `Download in ${lookName(skin)}` : "Download"}</Button>
            <Button size="sm" color="secondary" iconLeading={LinkExternal01} href={filterHref(picked)}>Filter page</Button>
            <Button size="sm" color="tertiary" onClick={() => onPick(null)}>{doc ? "Back to my filter" : "Close"}</Button>
          </> : doc ? <>
            <Button size="sm" iconLeading={Edit05} href="/editor">Open in the editor</Button>
            <Button size="sm" color="secondary" iconLeading={Download01} isDisabled={busy} onClick={download}>{skin ? `Download in ${lookName(skin)}` : "Download"}</Button>
          </> : <Button size="sm" iconLeading={Edit05} href="/editor">Make your own</Button>}
        </div>
      </div>
      <FilterPreview items={items} drop={drop} isLoading={state === "loading"} emptyText={state === "none" ? "This filter was uploaded as a file, so it can only be shown on its own page." : state === "error" ? "The preview couldn't load. Try again in a minute." : undefined}
        controls={<>
          {(doc || picked) && <PreviewChoice label="Showing" value={picked ? "picked" : "mine"} onChange={(v) => v === "mine" && onPick(null)}
            options={[...(doc ? [["mine", "My filter"] as [string, string]] : []), ...(picked ? [["picked", picked.name] as [string, string]] : [])]} />}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="mr-1 text-sm text-tertiary">Look</span>
            <div className="w-72 max-w-full"><Picker label="Look" value={skin} placeholder="Each filter's own look" onChange={onSkin} options={LOOK_OPTIONS} /></div>
            {skin && <span className="text-sm text-tertiary">Every filter below is shown and downloaded in {lookName(skin)}. <button type="button" className="underline hover:text-secondary" onClick={() => onSkin("")}>Use their own looks</button></span>}
          </div>
          <StageChoice value={stage} onChange={setStage} />
        </>} />
      {templateById(skin) && <p className="text-center text-sm text-tertiary">{templateById(skin)!.tagline}</p>}
    </div>
  );
}
