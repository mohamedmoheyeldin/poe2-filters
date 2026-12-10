/**
 * Main filters on /filters: one card per look ("Emberforge"), and the options box that opens when
 * a card is picked. Strictness, class and sounds are choices inside it, so the list stays short.
 * The finished filter is built in the browser from the choices (cloud/src/filter/mains.ts).
 */
import { useEffect, useMemo, useState } from "react";
import { Download01, Edit05, Link01, XClose } from "@untitledui/icons";
import { CLASS_WEAPONS, CLASSES_SOON, SOON_TEXT, STRICTNESS, STRICTNESS_NAMES } from "@shared/lists";
import { AUTO_LEVELS, mainName, mainRecipe, type MainChoice } from "@filter/mains";
import { SOUND_LIBRARY, libraryById } from "@filter/sound-library";
import { FAMILIES, NEVERSINK_LOOK, SOUND_PACKS, TEMPLATES, defaultLibrary, formWords, templateById, DEFAULT_FORM } from "@filter/template";
import { Button } from "@/components/base/buttons/button";
import { ItemLabel } from "@/components/poe2/item-label";
import { lookSample, type FilterCardData } from "@/components/poe2/community";
import type { PreviewItem } from "@/components/poe2/loot-preview";
import { FilterPreview, StageChoice, stageArea, useDrop } from "@/components/poe2/preview-panel";
import { Picker } from "@/components/poe2/search-panel";
import { api } from "@/lib/api";
import { downloadFilter } from "@/lib/downloads";
import { buildFilter, fileName, saveFile, shareCode } from "@/lib/filter-build";
import { cx } from "@/utils/cx";

export interface Main { id: string; name: string; tagline: string; family: string; familyName: string; tags: string[] }

const FAMILY_NAME: Record<string, string> = Object.fromEntries(FAMILIES.map((f) => [f.id, f.name]));
const FAMILY_ORDER: Record<string, number> = Object.fromEntries(FAMILIES.map((f, i) => [f.id, i]));
const NEVERSINK_MAIN: Main = {
  id: NEVERSINK_LOOK, name: "NeverSink's filter", family: "neversink", familyName: "By NeverSink", tags: ["neversink", "original"],
  tagline: "NeverSink's own filter, exactly as NeverSink publishes it, in every strictness and color style. Updated here whenever NeverSink releases a new version.",
};
/** Every main filter: our looks family by family, with NeverSink's own filter right after the signature looks. */
export const MAINS: Main[] = (() => {
  const ours = TEMPLATES.map((t) => ({ id: t.id, name: t.name, tagline: t.tagline, family: t.family, familyName: FAMILY_NAME[t.family] ?? t.family, tags: t.tags }))
    .sort((a, b) => (FAMILY_ORDER[a.family] ?? 99) - (FAMILY_ORDER[b.family] ?? 99));
  const at = ours.findIndex((m) => m.family !== "signature" && m.family !== "exclusive");
  return [...ours.slice(0, at), NEVERSINK_MAIN, ...ours.slice(at)];
})();

const STYLE_LABEL: Record<string, string> = { NORMAL: "Normal", DARKMODE: "Dark Mode", CUSTOMSOUNDS: "Custom Sounds" };
const styleName = (s: string) => STYLE_LABEL[s] ?? s.charAt(0) + s.slice(1).toLowerCase();

/** One main filter in the list. */
export function MainCard({ m, open, onOpen }: { m: Main; open: boolean; onOpen: () => void }) {
  const sample = lookSample(m.id).slice(0, 4);
  const ns = m.id === NEVERSINK_LOOK;
  return (
    <article className={cx("p2-plate p2-plate-link flex w-full flex-col overflow-hidden rounded-xl border bg-secondary", open && "ring-2 ring-brand")}>
      <button type="button" onClick={onOpen} aria-expanded={open} aria-label={`${m.name}: choose strictness, class and sounds`}
        className="flex flex-1 flex-col text-center outline-focus-ring focus-visible:outline-2">
        <div className="lp2-sample flex min-h-20 w-full flex-wrap items-center justify-center gap-2 px-3 py-4" aria-hidden>
          {sample.map((p, i) => <ItemLabel key={i} text={p.text} look={p.look} scale={0.8} />)}
        </div>
        <div className="flex flex-1 flex-col items-center gap-2 p-5">
          <h3 className="font-display text-lg text-primary">{m.name}</h3>
          <p className="text-sm text-tertiary">{ns ? <>by <b className="text-[var(--p2-neversink)]">NeverSink</b></> : <>by poe2filters.com · {m.familyName}</>}</p>
          <p className="line-clamp-3 text-md text-secondary">{m.tagline}</p>
          <span className="mt-auto pt-2 text-sm font-semibold text-brand-secondary">{open ? "Options are open above" : ns ? "Choose its style" : "Choose class and sounds"}</span>
        </div>
      </button>
    </article>
  );
}

/** The choices of the open main filter, kept in the page address. */
export function readChoice(q: Record<string, string>): MainChoice {
  // Strictness is Auto unless a level is picked: the desktop app changes it as the character levels.
  const fixed = q.level !== undefined && /^[0-6]$/.test(q.level);
  // Class: a name, "all" (Any class) or "auto" (LootSync reads it from the game). Left open, it is
  // Auto together with Auto strictness, and Any class with a fixed strictness.
  const raw = q.cls ?? "";
  const clsAuto = raw === "auto" || (!fixed && !raw);
  return { look: q.main ?? "", level: fixed ? Number(q.level) : AUTO_LEVELS.maps, auto: !fixed, clsAuto, cls: clsAuto || raw === "all" ? "" : raw, library: q.lib ?? "", pack: q.pack ?? "", style: q.style ?? "" };
}

/** The class to keep in the address when the strictness changes between Auto and a fixed one, so the class choice stays what it was. */
export const keepClass = (c: MainChoice, fixed: boolean): string => (c.clsAuto ? (fixed ? "auto" : "") : c.cls ? c.cls : fixed ? "" : "all");

/** The options box of one main filter: choices, what you get, a live preview and the buttons. */
export function MainOptions({ m, choice, onChange, onClose }: { m: Main; choice: MainChoice; onChange: (patch: Record<string, string>) => void; onClose: () => void }) {
  const ns = m.id === NEVERSINK_LOOK;
  const t = ns ? undefined : templateById(m.id);
  const [stage, setStage] = useState("endgame");
  const auto = !!choice.auto;
  const clsAuto = !ns && !!choice.clsAuto;
  /** LootSync is in play: the desktop app keeps the strictness, the class, or both matched. */
  const sync = auto || clsAuto;
  // Auto: the preview (and a plain download) show what the desktop app loads for the loot's area.
  const level = auto ? (stage === "campaign" ? AUTO_LEVELS.campaign : AUTO_LEVELS.maps) : choice.level;
  const shown: MainChoice = { ...choice, level, auto: false };
  const recipe = useMemo(() => mainRecipe(shown), [JSON.stringify(shown)]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = mainName(choice);
  const fileTitle = mainName(shown);
  const levelName = (i: number) => STRICTNESS_NAMES[STRICTNESS[i]];
  const drop = useDrop();
  const [built, setBuilt] = useState<{ text: string; toItems: typeof import("@/lib/preview").previewFromText } | null>(null);
  const [items, setItems] = useState<PreviewItem[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  // NeverSink's own files, for the download button and the list of his color styles.
  const [nsFiles, setNsFiles] = useState<FilterCardData[]>([]);

  useEffect(() => {
    let gone = false;
    setState("loading");
    Promise.all([buildFilter(recipe), import("@/lib/preview")])
      .then(([text, { previewFromText }]) => { if (!gone) setBuilt({ text, toItems: previewFromText }); })
      .catch(() => { if (!gone) setState("error"); });
    return () => { gone = true; };
  }, [recipe]);
  useEffect(() => { if (built) { setItems(built.toItems(built.text, stageArea(stage), drop.drop)); setState("ready"); } }, [built, stage, drop.drop]);
  useEffect(() => {
    if (!ns) return;
    let gone = false;
    api<{ items: FilterCardData[] }>(`/api/filters?source=neversink&strictness=${STRICTNESS[level]}`).then((r) => { if (!gone) setNsFiles(r.items); }).catch(() => {});
    return () => { gone = true; };
  }, [ns, level]);

  const style = (choice.style || "NORMAL").toUpperCase();
  const styles = [...new Set(["NORMAL", ...nsFiles.map((f) => /\|(\w+)$/.exec(f.baseKey ?? "")?.[1] ?? "NORMAL")])];
  const nsFile = nsFiles.find((f) => (f.baseKey ?? "").endsWith(`|${style}`));
  const lib = t ? (choice.library === "none" ? null : libraryById(choice.library) ?? libraryById(defaultLibrary(t))) : null;
  const pack = SOUND_PACKS.find((p) => p.id === choice.pack);
  const flash = (text: string) => { setNote(text); window.setTimeout(() => setNote(""), 4000); };

  const download = async () => {
    setBusy(true);
    try {
      if (ns && nsFile) await downloadFilter(nsFile.id, nsFile.name);
      else saveFile(fileName(fileTitle), await buildFilter(recipe, fileTitle));
      if (sync) flash(`Downloaded ${ns && nsFile ? nsFile.name : fileTitle}. A file by itself doesn't change: the desktop app is what keeps it matched as you level.`);
    } catch { flash("The download didn't work. Try again in a moment."); } finally { setBusy(false); }
  };
  // The link carries the whole choice. With LootSync, "&auto=1" tells the desktop app to keep it
  // matched: "cls" is the class ("" = from the game, "all" = Any class) and "level" a fixed strictness.
  const syncPart = () => `&auto=1${ns ? "" : `&cls=${clsAuto ? "" : choice.cls && CLASS_WEAPONS[choice.cls] ? encodeURIComponent(choice.cls) : "all"}`}${auto ? "" : `&level=${choice.level}`}`;
  const editorLink = async () => `${location.origin}/editor#f=${await shareCode(name, mainRecipe({ ...choice, level: auto ? AUTO_LEVELS.maps : choice.level }))}${sync ? syncPart() : ""}`;
  const customize = async () => { location.href = await editorLink(); };
  const copy = async () => {
    const url = await editorLink();
    try { await navigator.clipboard.writeText(url); flash(sync ? `Link copied. Paste it in the desktop app: LootSync keeps this filter's ${[auto && "strictness", clsAuto && "class"].filter(Boolean).join(" and ")} matched to your character.` : "Link copied. Paste it in the desktop app to install this filter and keep it updated, or open it to change it in the editor."); } catch { flash(url); }
  };

  const facts: [string, string][] = ns ? [
    ["Made by", "NeverSink. Unchanged."],
    ["Updates", "Whenever NeverSink releases a new version"],
  ] : [
    ["Look", formWords(t?.form ?? DEFAULT_FORM).slice(0, 3).map((w, i) => (i ? w.charAt(0).toLowerCase() + w.slice(1) : w)).join(", ") || "Classic framed labels"],
    ["Sounds", lib ? `${lib.name}, a poe2filters.com sound pack. Without its files the game's alerts play.` : "The game's own alerts"],
    ["Item tiers", auto ? "poe2filters.com's own, at the strictness that fits your character, kept up to date automatically" : "poe2filters.com's own, at the strictness you pick, kept up to date automatically"],
  ];

  return (
    <div className="p2-plate flex flex-col gap-5 rounded-xl border border-brand! bg-secondary p-5">
      <div className="flex flex-col items-center gap-1 text-center">
        <p className="fp-kicker">{ns ? "By NeverSink" : `${m.familyName} · by poe2filters.com`}</p>
        <h3 className="font-display text-2xl text-primary">{m.name}</h3>
        <p className="max-w-3xl text-md text-secondary">{t?.description || m.tagline}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="flex flex-col gap-1 text-start"><span className="sp-label-inline">Strictness</span>
          <Picker label="Strictness" value={auto ? "" : String(choice.level)} placeholder="LootSync (Auto)" onChange={(v) => onChange({ level: v, ...(ns ? {} : { cls: keepClass(choice, v !== "") }) })}
            options={STRICTNESS.map((s, i) => ({ value: String(i), label: STRICTNESS_NAMES[s] }))} /></label>
        {ns ? (
          <label className="flex flex-col gap-1 text-start"><span className="sp-label-inline">NeverSink's color style</span>
            <Picker label="Color style" value={style === "NORMAL" ? "" : style} placeholder="Normal" onChange={(v) => onChange({ style: v })}
              options={styles.filter((s) => s !== "NORMAL").map((s) => ({ value: s, label: styleName(s) }))} /></label>
        ) : <>
          <label className="flex flex-col gap-1 text-start"><span className="sp-label-inline">Your class</span>
            <Picker label="Your class" value={clsAuto ? "auto" : choice.cls ?? ""} placeholder="Any class" onChange={(v) => onChange({ cls: v === "auto" ? (auto ? "" : "auto") : v === "" ? (auto ? "all" : "") : v })}
              options={[{ value: "auto", label: "LootSync (Auto)", hint: "Your class, read from the game" }, ...Object.keys(CLASS_WEAPONS).map((c) => ({ value: c, label: c, hint: CLASS_WEAPONS[c].slice(0, 3).join(", ") })), ...CLASSES_SOON.map((c) => ({ value: c, label: c, hint: SOON_TEXT, disabled: true }))]} /></label>
          <label className="flex flex-col gap-1 text-start"><span className="sp-label-inline">Sounds</span>
            <Picker label="Sounds" value={choice.library ?? ""} placeholder={`This look's own${t ? ` (${libraryById(defaultLibrary(t))?.name ?? ""})` : ""}`} onChange={(v) => onChange({ lib: v })}
              options={[{ value: "none", label: "The game's alerts only" }, ...SOUND_LIBRARY.map((p) => ({ value: p.id, label: p.name, hint: p.text }))]} /></label>
          <label className="flex flex-col gap-1 text-start"><span className="sp-label-inline">What makes a sound</span>
            <Picker label="What makes a sound" value={choice.pack ?? ""} placeholder="This look's own alerts" onChange={(v) => onChange({ pack: v })}
              options={SOUND_PACKS.map((p) => ({ value: p.id, label: p.name, hint: p.text }))} /></label>
        </>}
      </div>
      <p className="text-center text-md text-primary" role="status">
        You get <b>{name}</b>{!ns && choice.cls && CLASS_WEAPONS[choice.cls] ? `: weapons and armor a ${choice.cls} uses stand out, and weapons it can't use are hidden` : ""}{pack ? `, with the ${pack.name} alerts` : ""}.
      </p>
      {sync && (
        <p className="mx-auto max-w-3xl text-center text-sm text-secondary">
          <b><a className="underline hover:text-primary" href="/lootsync">LootSync</a></b>, in the free desktop app, keeps this filter matched to your character.{" "}
          {auto ? `Strictness: ${levelName(AUTO_LEVELS.campaign)} in the campaign and ${levelName(AUTO_LEVELS.maps)} from maps on (both can be changed in the app). ` : `Strictness stays ${levelName(level)}. `}
          {ns ? "" : clsAuto ? "Class: read from the game the first time your character levels up; until then the filter is for any class. " : choice.cls ? `Class: stays ${choice.cls}. ` : "Class: stays Any class. "}
          Each time something changes, the app tells you and you press the reload button in the game's options once.{" "}
          {ns ? "In the app, pick NeverSink's filter under LootSync on the Filters page." : "Copy the link and paste it in the app."} Without the app, Download gives you the {levelName(level)} file{clsAuto ? " for any class" : ""}.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {sync && !ns && <Button size="lg" iconLeading={Link01} onClick={() => void copy()}>Copy link for the app</Button>}
        <Button size="lg" color={sync && !ns ? "secondary" : "primary"} iconLeading={Download01} isDisabled={busy} onClick={() => void download()}>{auto ? `Download ${levelName(level)}` : "Download"}</Button>
        {!ns && <Button size="lg" color="secondary" iconLeading={Edit05} onClick={() => void customize()}>Change more in the editor</Button>}
        {!sync && !ns && <Button size="lg" color="secondary" iconLeading={Link01} onClick={() => void copy()}>Copy link for the app</Button>}
        {ns && nsFile && <Button size="lg" color="secondary" href={`/filters/${nsFile.slug}`}>Filter page</Button>}
        <Button size="lg" color="tertiary" iconLeading={XClose} onClick={onClose}>Close</Button>
      </div>
      {note && <p className="text-center text-sm text-tertiary" role="status">{note}</p>}
      {!ns && lib && <p className="text-center text-sm text-tertiary">The {lib.name} sounds play when their files sit next to the filter. The desktop app puts them there for you, or <a className="underline hover:text-secondary" href={`/sounds/p2f-${lib.id}-sounds.zip`}>download the sound files</a> and unzip them into the same folder.</p>}
      <dl className="fp-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <FilterPreview items={items} drop={drop} isLoading={state === "loading"} emptyText={state === "error" ? "The preview couldn't load. Try again in a moment." : undefined}
        controls={<StageChoice value={stage} onChange={setStage} />} />
    </div>
  );
}
