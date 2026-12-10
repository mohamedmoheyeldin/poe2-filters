/**
 * /filters: pick a filter. First the main filters, one card per look ("Emberforge"): pressing a
 * card opens its options (strictness, class, sounds), a live preview and the download. Every
 * filter is made by poe2filters.com (players' publishing was retired). Every choice lives in the URL.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, SearchLg, XClose } from "@untitledui/icons";
import { CLASSES, CLASSES_SOON, SOON_TEXT, STRICTNESS, STRICTNESS_LABELS } from "@shared/lists";
import { Button } from "@/components/base/buttons/button";
import { EmptyPanel } from "@/components/poe2/states";
import { FilterDirectory } from "@/components/poe2/filter-directory";
import { PageHeader, Section, SiteShell } from "@/components/site-shell";
import { ChipChoice } from "@/components/poe2/search-panel";
import { FiltersPreview } from "@/components/poe2/filters-preview";
import { FAMILIES, TEMPLATES } from "@filter/template";
import { filterCounts, roundedDown } from "@filter/counts";
import { MAINS, MainCard, MainOptions, keepClass, readChoice } from "@/components/poe2/main-filters";
import { LaunchBanner } from "@/components/poe2/launch-banner";

function useQueryState() {
  const read = () => Object.fromEntries(new URLSearchParams(location.search));
  const [q, setQ] = useState<Record<string, string>>(read);
  const update = (patch: Record<string, string>) => {
    const next = { ...q, ...patch };
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    if (!("page" in patch)) delete next.page;
    setQ(next);
    history.replaceState(null, "", `${location.pathname}${Object.keys(next).length ? `?${new URLSearchParams(next)}` : ""}`);
  };
  return [q, update] as const;
}

/** Kinds of look to narrow the main filters by: the look families first, then a few of the looks' own tags. */
const MOODS: [string, string][] = ([
  ["signature", "Signature"], ["exclusive", "Exclusive"], ["pro", "Pro: clean"], ["accessible", "Easy to see"], ["quiet", "Calm and quiet"], ["dark", "Dark"], ["bright", "Bright"],
  ["vivid", "Neon and vivid"], ["natural", "Earthy"], ["loud", "Loud and bold"], ["color-blind", "Color-blind safe"], ["minimal", "Minimal"], ["apps", "Famous themes"], ["games", "Game moods"],
  ["elements", "Elements and weather"], ["gems", "Gems and metals"], ["skies", "Seasons and skies"], ["wilds", "Wild places"], ["myth", "Myth and legend"], ["craft", "Art and craft"], ["realms", "Ancient realms"], ["light", "Light labels"],
] as [string, string][]).filter(([m]) => FAMILIES.some((f) => f.id === m) || TEMPLATES.some((t) => t.tags.includes(m)));

/** Where the player is in the game: sets the strictness a card opens with. */
/** Strictness quick picks: Auto (no level in the address), or one fixed level. */
const LEVELS: [string, string][] = [1, 3, 4, 5].map((i) => [String(i), STRICTNESS_LABELS[STRICTNESS[i]]]);
const PAGE = 24;

const COUNTS = filterCounts();

/** The owner's promise (Eldin, 2026-12-10), also on the home page and About. */
const PROMISE = "I'll do my best to keep every filter here, and everything else on poe2filters.com, up to date. And I keep adding new filters.";

export default function Filters() {
  const [q, update] = useQueryState();

  // ---- Main filters -------------------------------------------------------------------------
  // Older links: ?look=<id> opens that main filter.
  useEffect(() => {
    if (q.main) return;
    else if (q.look && MAINS.some((m) => m.id === q.look)) update({ main: q.look, look: "" });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [find, setFind] = useState(q.find ?? "");
  const [shown, setShown] = useState(PAGE);
  const mains = useMemo(() => {
    const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return MAINS.filter((m) => (!q.mood || m.family === q.mood || m.tags.includes(q.mood))
      && words.every((w) => `${m.name} ${m.tagline} ${m.familyName} ${m.tags.join(" ")}`.toLowerCase().includes(w)));
  }, [find, q.mood]);
  useEffect(() => setShown(PAGE), [find, q.mood]);
  const open = MAINS.find((m) => m.id === q.main);
  const choice = readChoice(q);
  const optionsRef = useRef<HTMLDivElement>(null);
  const openMain = (id: string) => {
    update({ main: q.main === id ? "" : id, lib: "", pack: "", style: "", size: "" });
    if (q.main !== id) window.setTimeout(() => optionsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  // ---- The visitor's own filter from the editor, on real loot ---------------------------------
  const [skin, setSkin] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const openPreview = () => { setPreviewOpen(true); window.setTimeout(() => previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };

  return (
    <SiteShell active="/filters">
      <PageHeader
        kicker="Pick one to start from"
        title="Filters"
        lead="Pick a look you like, then your class and its sounds. Strictness is Auto: with the desktop app it changes as your character levels. Every filter is kept up to date automatically."
        actions={<Button size="lg" href="/editor">Make your own</Button>}
      >
        <p className="max-w-2xl text-md text-secondary">{PROMISE}</p>
        <p className="text-sm text-tertiary">On PlayStation or Xbox? <a className="underline hover:text-secondary" href="/console">How to put a filter on your account</a></p>
        <LaunchBanner />
      </PageHeader>

      <Section title="Pick a filter"
        actions={!previewOpen && <Button size="sm" color="secondary" iconLeading={Eye} onClick={openPreview}>Preview your own filter</Button>}
        lead={`The biggest collection of ready-made Path of Exile 2 filters: ${COUNTS.looks} looks and more than ${roundedDown(COUNTS.filters).replace("+", "")} filters across every class and strictness, each in ${COUNTS.sizes} text sizes. Press a look to choose its class, sounds and text size, and to see it on real loot.`}>
        <div className="flex flex-col items-center gap-3">
          <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Strictness">
            <span className="sp-label-inline">Strictness</span>
            <Button size="sm" color={choice.auto ? "primary" : "tertiary"} aria-pressed={!!choice.auto} onClick={() => update({ level: "", cls: keepClass(choice, false) })}>Adaptive (Auto)</Button>
            {LEVELS.map(([v, l]) => (
              <Button key={v} size="sm" color={q.level === v ? "primary" : "tertiary"} aria-pressed={q.level === v} onClick={() => update({ level: q.level === v ? "" : v, cls: keepClass(choice, q.level !== v) })}>{l}</Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Your class">
            <span className="sp-label-inline">Class</span>
            <Button size="sm" color={choice.clsAuto ? "primary" : "tertiary"} aria-pressed={!!choice.clsAuto} onClick={() => update({ cls: choice.auto ? "" : "auto" })}>Adaptive (Auto)</Button>
            <Button size="sm" color={!choice.clsAuto && !choice.cls ? "primary" : "tertiary"} aria-pressed={!choice.clsAuto && !choice.cls} onClick={() => update({ cls: choice.auto ? "all" : "" })}>Any class</Button>
            {Object.keys(CLASSES).map((c) => (
              <Button key={c} size="sm" color={q.cls === c ? "primary" : "tertiary"} aria-pressed={q.cls === c} onClick={() => update({ cls: q.cls === c ? "" : c })}>{c}</Button>
            ))}
            {CLASSES_SOON.map((c) => (
              <Button key={c} size="sm" color="tertiary" isDisabled aria-label={`${c}: ${SOON_TEXT}`}>{c} <span className="p2-soon">{SOON_TEXT}</span></Button>
            ))}
          </div>
          <label className="sp-search w-full max-w-xl">
            <SearchLg className="size-5 shrink-0 text-tertiary" aria-hidden />
            <input type="search" placeholder="Search looks, e.g. dark, gold, neon, quiet…" aria-label="Search the main filters" value={find}
              onChange={(e) => { setFind(e.target.value); update({ find: e.target.value.trim() }); }} />
          </label>
          <div className="[&>div]:justify-center"><ChipChoice label="Kind of look" value={q.mood ?? ""} options={MOODS} onChange={(v) => update({ mood: v })} /></div>
        </div>

        <div ref={optionsRef} className="scroll-mt-24">
          {open && <MainOptions key={open.id} m={open} choice={choice} onChange={update} onClose={() => update({ main: "", lib: "", pack: "", size: "" })} />}
        </div>

        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {mains.slice(0, shown).map((m) => <MainCard key={m.id} m={m} open={q.main === m.id} onOpen={() => openMain(m.id)} />)}
        </div>
        {mains.length === 0 && (
          <EmptyPanel title="No filters match" actions={<Button color="secondary" onClick={() => { setFind(""); update({ find: "", mood: "" }); }}>Show all</Button>}>
            <p>Try another word or another kind of look.</p>
          </EmptyPanel>
        )}
        {mains.length > shown && (
          <div className="flex flex-col items-center gap-2">
            <p className="text-sm text-tertiary">Showing {shown} of {mains.length}</p>
            <Button color="secondary" onClick={() => setShown((n) => n + PAGE)}>Show more</Button>
          </div>
        )}
      </Section>

      {previewOpen && (
        <Section title="Preview" lead="Your own filter from the editor, with your changes, on real loot."
          actions={<Button size="sm" color="secondary" iconLeading={XClose} onClick={() => { setPreviewOpen(false); setSkin(""); }}>Close the preview</Button>}>
          <div ref={previewRef} className="scroll-mt-24">
            <FiltersPreview picked={null} onPick={() => {}} skin={skin} onSkin={setSkin} />
          </div>
        </Section>
      )}

      <FilterDirectory last />
    </SiteShell>
  );
}
