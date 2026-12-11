/**
 * Main filters on /filters: one card per look ("Emberforge"), and the options box that opens when
 * a card is picked. Strictness, class and sounds are choices inside it, so the list stays short.
 * The finished filter is built in the browser from the choices (cloud/src/filter/mains.ts).
 */
import { useEffect, useMemo, useState } from "react";
import { Download01, Edit05, Link01, XClose } from "@untitledui/icons";
import { CLASS_WEAPONS, CLASSES_SOON, SOON_TEXT, STRICTNESS, STRICTNESS_LABELS, STRICTNESS_NAMES } from "@shared/lists";
import { TEXT_SIZES, TEXT_SIZE_NAMES, textSizeOf, type TextSize } from "@filter/counts";
import { AUTO_LEVELS, mainName, mainRecipe, type MainChoice } from "@filter/mains";
import { SOUND_LIBRARY, libraryById } from "@filter/sound-library";
import { FAMILIES, SOUND_PACKS, TEMPLATES, defaultLibrary, formWords, templateById, DEFAULT_FORM } from "@filter/template";
import { Button } from "@/components/base/buttons/button";
import { ItemLabel } from "@/components/poe2/item-label";
import { lookSample } from "@/components/poe2/community";
import type { PreviewItem } from "@/components/poe2/loot-preview";
import { FilterPreview, StageChoice, stageArea, useDrop } from "@/components/poe2/preview-panel";
import { Picker } from "@/components/poe2/search-panel";
import { buildFilter, fileName, saveFile, shareCode } from "@/lib/filter-build";
import { cx } from "@/utils/cx";
import { InstallWithApp } from "@/components/poe2/install-with-app";
import { canInstallWithApp, shareAppLink } from "@shared/app-link";

export interface Main { id: string; name: string; tagline: string; family: string; familyName: string; tags: string[] }

const FAMILY_NAME: Record<string, string> = Object.fromEntries(FAMILIES.map((f) => [f.id, f.name]));
const FAMILY_ORDER: Record<string, number> = Object.fromEntries(FAMILIES.map((f, i) => [f.id, i]));
/** Every main filter: the site's looks, family by family. */
export const MAINS: Main[] = TEMPLATES.map((t) => ({ id: t.id, name: t.name, tagline: t.tagline, family: t.family, familyName: FAMILY_NAME[t.family] ?? t.family, tags: t.tags }))
  .sort((a, b) => (FAMILY_ORDER[a.family] ?? 99) - (FAMILY_ORDER[b.family] ?? 99));

/** One main filter in the list. */
export function MainCard({ m, open, onOpen }: { m: Main; open: boolean; onOpen: () => void }) {
  const sample = lookSample(m.id).slice(0, 4);
  return (
    <article className={cx("p2-plate p2-plate-link flex w-full flex-col overflow-hidden rounded-xl border bg-secondary", open && "ring-2 ring-brand")}>
      <button type="button" onClick={onOpen} aria-expanded={open}
        className="flex flex-1 flex-col text-center outline-focus-ring focus-visible:outline-2">
        <div className="lp2-sample flex min-h-20 w-full flex-wrap items-center justify-center gap-2 px-3 py-4" aria-hidden>
          {sample.map((p, i) => <ItemLabel key={i} text={p.text} look={p.look} scale={0.8} />)}
        </div>
        <div className="flex flex-1 flex-col items-center gap-2 p-5">
          <h3 className="font-display text-lg text-primary">{m.name}</h3>
          <p className="text-sm text-tertiary">by poe2filters.com · {m.familyName}</p>
          <p className="line-clamp-3 text-md text-secondary">{m.tagline}</p>
          <span className="mt-auto pt-2 text-sm font-semibold text-brand-secondary">{open ? "Options are open above" : "Choose class and sounds"}</span>
        </div>
      </button>
    </article>
  );
}

/** The choices of the open main filter, kept in the page address. */
export function readChoice(q: Record<string, string>): MainChoice {
  // Strictness is Auto unless a level is picked: the desktop app changes it as the character levels.
  const fixed = q.level !== undefined && /^[0-6]$/.test(q.level);
  // Class: a name, "all" (Any class) or "auto" (Adaptive Filtering reads it from the game). Left open, it is
  // Auto together with Auto strictness, and Any class with a fixed strictness.
  const raw = q.cls ?? "";
  const clsAuto = raw === "auto" || (!fixed && !raw);
  return { look: q.main ?? "", level: fixed ? Number(q.level) : AUTO_LEVELS.maps, auto: !fixed, clsAuto, cls: clsAuto || raw === "all" ? "" : raw, library: q.lib ?? "", pack: q.pack ?? "", size: textSizeOf(q.size) === "default" ? "" : q.size };
}

/** The class to keep in the address when the strictness changes between Auto and a fixed one, so the class choice stays what it was. */
export const keepClass = (c: MainChoice, fixed: boolean): string => (c.clsAuto ? (fixed ? "auto" : "") : c.cls ? c.cls : fixed ? "" : "all");

/** The options box of one main filter: choices, what you get, a live preview and the buttons. */
export function MainOptions({ m, choice, onChange, onClose }: { m: Main; choice: MainChoice; onChange: (patch: Record<string, string>) => void; onClose: () => void }) {
  const t = templateById(m.id);
  const [stage, setStage] = useState("endgame");
  const auto = !!choice.auto;
  const clsAuto = !!choice.clsAuto;
  /** Adaptive Filtering is in play: the desktop app keeps the strictness, the class, or both matched. */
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

  useEffect(() => {
    let gone = false;
    setState("loading");
    Promise.all([buildFilter(recipe), import("@/lib/preview")])
      .then(([text, { previewFromText }]) => { if (!gone) setBuilt({ text, toItems: previewFromText }); })
      .catch(() => { if (!gone) setState("error"); });
    return () => { gone = true; };
  }, [recipe]);
  useEffect(() => { if (built) { setItems(built.toItems(built.text, stageArea(stage), drop.drop)); setState("ready"); } }, [built, stage, drop.drop]);
  // Game sounds are the default. An extra pack plays only when the player picks one (it needs .mp3 files, PC only).
  const lib = libraryById(choice.library) ?? null;
  const suited = t ? defaultLibrary(t) : "";
  const extraPacks = [...SOUND_LIBRARY].sort((x, y) => Number(y.id === suited) - Number(x.id === suited));
  const pack = SOUND_PACKS.find((p) => p.id === choice.pack);
  const flash = (text: string) => { setNote(text); window.setTimeout(() => setNote(""), 4000); };

  const download = async () => {
    setBusy(true);
    try {
      saveFile(fileName(fileTitle), await buildFilter(recipe, fileTitle));
      if (sync) flash(`Downloaded ${fileTitle}. A file by itself doesn't change: the desktop app is what keeps it matched as you level.`);
    } catch { flash("The download didn't work. Try again in a moment."); } finally { setBusy(false); }
  };
  // The link carries the whole choice. With Adaptive Filtering, "&auto=1" tells the desktop app to keep it
  // matched: "cls" is the class ("" = from the game, "all" = Any class) and "level" a fixed strictness.
  const syncPart = () => `&auto=1&cls=${clsAuto ? "" : choice.cls && CLASS_WEAPONS[choice.cls] ? encodeURIComponent(choice.cls) : "all"}${auto ? "" : `&level=${choice.level}`}`;
  const editorLink = async () => `${location.origin}/editor#f=${await shareCode(name, mainRecipe({ ...choice, level: auto ? AUTO_LEVELS.maps : choice.level }))}${sync ? syncPart() : ""}`;
  const customize = async () => { location.href = await editorLink(); };
  // The same choice as the link, for the desktop app (poe2filters://install, see @shared/app-link).
  // The class Adaptive Filtering uses: "" = read from the game, "all" = Any class.
  let appCls = "all";
  if (clsAuto) appCls = "";
  else if (choice.cls && CLASS_WEAPONS[choice.cls]) appCls = choice.cls;
  const appLink = async () => shareAppLink(await shareCode(name, mainRecipe({ ...choice, level: auto ? AUTO_LEVELS.maps : choice.level })),
    sync, appCls, auto ? undefined : choice.level);
  const withApp = canInstallWithApp();
  const copy = async () => {
    const url = await editorLink();
    try { await navigator.clipboard.writeText(url); flash(sync ? "Link copied. Paste it in the desktop app: Adaptive Filtering keeps this filter fitted to your character." : "Link copied. Paste it in the desktop app to install this filter and keep it updated, or open it to change it in the editor."); } catch { flash(url); }
  };

  const facts: [string, string][] = [
    ["Look", formWords(t?.form ?? DEFAULT_FORM).slice(0, 3).map((w, i) => (i ? w.charAt(0).toLowerCase() + w.slice(1) : w)).join(", ") || "Classic framed labels"],
    ["Sounds", lib ? `${lib.name}, an extra sound pack for PC. It needs its .mp3 files in your filter folder (the desktop app takes care of that and keeps them in their own poe2filters-sounds folder). Without them, and on console, the game's built-in sounds play.` : "The game's built-in sounds. Nothing extra to download; the same on PC and console."],
    ["Item tiers", auto ? "poe2filters.com's own, at the strictness that fits your character, kept up to date automatically" : "poe2filters.com's own, at the strictness you pick, kept up to date automatically"],
  ];

  return (
    <div className="p2-plate flex flex-col gap-5 rounded-xl border border-brand! bg-secondary p-5">
      <div className="flex flex-col items-center gap-1 text-center">
        <p className="fp-kicker">{`${m.familyName} · by poe2filters.com`}</p>
        <h3 className="font-display text-2xl text-primary">{m.name}</h3>
        <p className="max-w-3xl text-md text-secondary">{t?.description || m.tagline}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <label className="flex flex-col gap-1 text-start"><span className="sp-label-inline">Strictness</span>
          <Picker label="Strictness" value={auto ? "" : String(choice.level)} placeholder="Adaptive (Auto)" onChange={(v) => onChange({ level: v, cls: keepClass(choice, v !== "") })}
            options={STRICTNESS.map((s, i) => ({ value: String(i), label: STRICTNESS_LABELS[s] }))} /></label>
          <label className="flex flex-col gap-1 text-start"><span className="sp-label-inline">Your class</span>
            <Picker label="Your class" value={clsAuto ? "auto" : choice.cls ?? ""} placeholder="Any class" onChange={(v) => onChange({ cls: v === "auto" ? (auto ? "" : "auto") : v === "" ? (auto ? "all" : "") : v })}
              options={[{ value: "auto", label: "Adaptive (Auto)", hint: "Your class, read from the game" }, ...Object.keys(CLASS_WEAPONS).map((c) => ({ value: c, label: c, hint: CLASS_WEAPONS[c].slice(0, 3).join(", ") })), ...CLASSES_SOON.map((c) => ({ value: c, label: c, hint: SOON_TEXT, disabled: true }))]} /></label>
          <label className="flex flex-col gap-1 text-start"><span className="sp-label-inline">Game sounds</span>
            <Picker label="Game sounds" value={choice.pack ?? ""} placeholder="This look's own game sounds" onChange={(v) => onChange({ pack: v })}
              options={SOUND_PACKS.map((p) => ({ value: p.id, label: p.name, hint: `${p.text} Built into the game: PC and console.` }))} /></label>
          <label className="flex flex-col gap-1 text-start"><span className="sp-label-inline">Extra sound pack (.mp3, PC only)</span>
            <Picker label="Extra sound pack (.mp3, PC only)" value={lib?.id ?? ""} placeholder="None: game sounds only" onChange={(v) => onChange({ lib: v })}
              options={extraPacks.map((p) => ({ value: p.id, label: p.name, hint: `${p.id === suited ? "Suits this look. " : ""}${p.text} Needs .mp3 files, PC only.` }))} /></label>
          <label className="flex flex-col gap-1 text-start"><span className="sp-label-inline">Text size</span>
            <Picker label="Text size" value={choice.size ?? ""} placeholder="Standard (this look's own)" onChange={(v) => onChange({ size: v })}
              options={(Object.keys(TEXT_SIZES) as TextSize[]).filter((k) => k !== "default").map((k) => ({ value: k, label: TEXT_SIZE_NAMES[k], hint: k === "small" ? "Smaller labels, more of the ground stays visible" : k === "large" ? "Bigger labels, easier to read" : "The biggest labels, for big screens and couch play" }))} /></label>
      </div>
      <p className="text-center text-md text-primary" role="status">
        You get <b>{name}</b>{choice.cls && CLASS_WEAPONS[choice.cls] ? `: weapons and armor a ${choice.cls} uses stand out, and weapons it can't use are hidden` : ""}{pack ? `, with the ${pack.name} alerts` : ""}{choice.size ? `, in ${TEXT_SIZE_NAMES[textSizeOf(choice.size)].toLowerCase()} text` : ""}.
      </p>
      {sync && (
        <p className="mx-auto max-w-3xl text-center text-sm text-secondary">
          <b><a className="underline hover:text-primary" href="/adaptive">Adaptive Filtering</a></b> (Beta), in the free desktop app for PC, keeps this filter fitted to your character.{" "}
          {auto ? "Strictness: follows how far you are, looser while you level and tighter in the endgame. " : `Strictness stays ${levelName(level)}. `}
          {clsAuto ? "Class: read from the game the first time your character levels up; until then nothing is dimmed for your class. " : choice.cls ? `Class: stays ${choice.cls}. ` : "Class: stays Any class. "}
          Each time something changes, the app tells you and you press Reload in the game's options once.{" "}
          Press Install with the app, or copy the link and paste it in the app. Without the app, Download gives you the {levelName(level)} file{clsAuto ? " for any class" : ""}. Not available on PlayStation or Xbox: there you change strictness by hand (<a className="underline hover:text-primary" href="/console#adaptive">why</a>).
        </p>
      )}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <InstallWithApp link={appLink} />
        {sync && !withApp && <Button size="lg" iconLeading={Link01} onClick={() => void copy()}>Copy link for the app</Button>}
        <Button size="lg" color={sync || withApp ? "secondary" : "primary"} iconLeading={Download01} isDisabled={busy} onClick={() => void download()}>{auto ? `Download ${levelName(level)}` : "Download"}</Button>
        <Button size="lg" color="secondary" iconLeading={Edit05} onClick={() => void customize()}>Change more in the editor</Button>
        {(!sync || withApp) && <Button size="lg" color="secondary" iconLeading={Link01} onClick={() => void copy()}>Copy link for the app</Button>}
        <Button size="lg" color="tertiary" iconLeading={XClose} onClick={onClose}>Close</Button>
      </div>
      {note && <p className="text-center text-sm text-tertiary" role="status">{note}</p>}
      {lib && <p className="text-center text-sm text-tertiary">The {lib.name} sounds play when their files sit next to the filter. The desktop app does that for you and keeps them tidy in their own poe2filters-sounds folder, or <a className="underline hover:text-secondary" href={`/sounds/p2f-${lib.id}-sounds.zip`}>download the sound files</a> and unzip them into the same folder.</p>}
      <dl className="fp-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <FilterPreview items={items} drop={drop} isLoading={state === "loading"} emptyText={state === "error" ? "The preview couldn't load. Try again in a moment." : undefined}
        controls={<StageChoice value={stage} onChange={setStage} />} />
    </div>
  );
}
