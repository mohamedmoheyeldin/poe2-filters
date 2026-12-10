/**
 * /filters: pick a filter. First the main filters, one card per look ("Emberforge"): pressing a
 * card opens its options (strictness, class, sounds), a live preview and the download. Below
 * them, the filters players share, with their own search. Every choice lives in the URL.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, SearchLg, XClose } from "@untitledui/icons";
import { CLASSES, CLASSES_SOON, PURPOSES, SOON_TEXT, STRICTNESS, STRICTNESS_NAMES } from "@shared/lists";
import { Button } from "@/components/base/buttons/button";
import { EmptyPanel, ErrorPanel } from "@/components/poe2/states";
import { FilterDirectory } from "@/components/poe2/filter-directory";
import { FilterCard, FilterCardSkeleton, type FilterCardData } from "@/components/poe2/community";
import { PageHeader, Section, SiteShell } from "@/components/site-shell";
import { ChipChoice, Picker, type PickOption } from "@/components/poe2/search-panel";
import { api, filterHref } from "@/lib/api";
import { FiltersPreview, downloadInLook } from "@/components/poe2/filters-preview";
import { FAMILIES, TEMPLATES } from "@filter/template";
import { filterCounts, roundedDown } from "@filter/counts";
import { MAINS, MainCard, MainOptions, keepClass, readChoice } from "@/components/poe2/main-filters";
import { LaunchBanner } from "@/components/poe2/launch-banner";

const SORTS: PickOption[] = [
  { label: "Trending this week", value: "trending" },
  { label: "Newest", value: "new" },
  { label: "Recently updated", value: "updated" },
  { label: "Most downloaded", value: "downloads" },
  { label: "Best rated", value: "rating" },
];
const KINDS: PickOption[] = [{ value: "skin", label: "Skins (looks only)" }, { value: "all", label: "Filters and skins" }];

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
const LEVELS: [string, string][] = [["1", "Regular"], ["3", "Strict"], ["4", "Very Strict"], ["5", "Uber Strict"]];
const PAGE = 24;

const COUNTS = filterCounts();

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

  // ---- Filters players share ----------------------------------------------------------------
  const [search, setSearch] = useState(q.q ?? "");
  const [state, setState] = useState<{ status: "loading" | "ready" | "error"; items: FilterCardData[]; more: boolean; total?: number; pages?: number; error?: string }>({ status: "loading", items: [], more: false });
  // The address counts pages from 1, like the page says; the API counts from 0.
  const page = Math.max(0, Math.floor(Number(q.page) || 1) - 1);
  const goToPage = (n: number) => update({ page: n > 0 ? String(n + 1) : "" });
  const typing = useRef<number | undefined>(undefined);
  useEffect(() => {
    window.clearTimeout(typing.current);
    if ((q.q ?? "") === search.trim()) return;
    typing.current = window.setTimeout(() => update({ q: search.trim() }), 300);
    return () => window.clearTimeout(typing.current);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps
  const listKey = JSON.stringify([q.q, q.class, q.purpose, q.strictness, q.kind, q.sort, page]);
  useEffect(() => {
    setState((s) => ({ ...s, status: "loading" }));
    const params = new URLSearchParams({ source: "community", kind: q.kind ?? "filter" });
    for (const k of ["q", "class", "purpose", "strictness", "sort"]) if (q[k]) params.set(k, q[k]);
    if (page > 0) params.set("page", String(page));
    let gone = false;
    api<{ items: FilterCardData[]; more: boolean; total?: number; pages?: number }>(`/api/filters?${params}`)
      .then((r) => { if (!gone) setState({ status: "ready", items: r.items, more: r.more, total: r.total, pages: r.pages }); })
      .catch((e: Error) => { if (!gone) setState({ status: "error", items: [], more: false, error: e.message }); });
    return () => { gone = true; };
  }, [listKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const narrowed = !!(q.q || q.class || q.purpose || q.strictness || q.kind);
  const clearPlayers = () => { setSearch(""); update({ q: "", class: "", purpose: "", strictness: "", kind: "", sort: "" }); };
  const pageLabel = `Page ${page + 1}${state.pages ? ` of ${Math.max(state.pages, page + 1)}` : ""}`;

  // The preview of a player's filter (or the visitor's own from the editor).
  const [picked, setPicked] = useState<FilterCardData | null>(null);
  const [skin, setSkin] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const pick = (f: FilterCardData | null) => {
    setPicked(f);
    if (f) { setPreviewOpen(true); window.setTimeout(() => previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }
  };

  return (
    <SiteShell active="/filters">
      <PageHeader
        kicker="Pick one to start from"
        title="Filters"
        lead="Pick a look you like, then your class and its sounds. Strictness is Auto: with the desktop app it changes as your character levels. Every filter is kept up to date automatically."
        actions={<Button size="lg" href="/editor">Make your own</Button>}
      >
        <p className="text-sm text-tertiary">On PlayStation or Xbox? <a className="underline hover:text-secondary" href="/console">How to put a filter on your account</a></p>
        <LaunchBanner />
      </PageHeader>

      <Section title="Pick a filter" lead={`The biggest collection of ready-made Path of Exile 2 filters: ${COUNTS.looks} looks and more than ${roundedDown(COUNTS.filters).replace("+", "")} filters across every class and strictness, each in ${COUNTS.sizes} text sizes. Press a look to choose its class, sounds and text size, and to see it on real loot.`}>
        <div className="flex flex-col items-center gap-3">
          <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Strictness">
            <span className="sp-label-inline">Strictness</span>
            <Button size="sm" color={choice.auto ? "primary" : "tertiary"} aria-pressed={!!choice.auto} onClick={() => update({ level: "", cls: keepClass(choice, false) })}>LootSync (Auto)</Button>
            {LEVELS.map(([v, l]) => (
              <Button key={v} size="sm" color={q.level === v ? "primary" : "tertiary"} aria-pressed={q.level === v} onClick={() => update({ level: q.level === v ? "" : v, cls: keepClass(choice, q.level !== v) })}>{l}</Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Your class">
            <span className="sp-label-inline">Class</span>
            <Button size="sm" color={choice.clsAuto ? "primary" : "tertiary"} aria-pressed={!!choice.clsAuto} onClick={() => update({ cls: choice.auto ? "" : "auto" })}>LootSync (Auto)</Button>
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
        <Section title="Preview" lead="Your own filter from the editor, with your changes, or a filter a player shared."
          actions={<Button size="sm" color="secondary" iconLeading={XClose} onClick={() => { setPicked(null); setPreviewOpen(false); setSkin(""); }}>Close the preview</Button>}>
          <div ref={previewRef} className="scroll-mt-24">
            <FiltersPreview picked={picked} onPick={pick} skin={skin} onSkin={setSkin} />
          </div>
        </Section>
      )}

      <Section title={q.kind === "skin" ? "Skins shared by players" : "Shared by players"}
        lead="Filters other players made in the editor and published. Search them, or preview one on real loot."
        actions={!previewOpen && <Button size="sm" color="secondary" iconLeading={Eye} onClick={() => setPreviewOpen(true)}>Preview your own filter</Button>}>
        <div className="sp-panel" role="search">
          <div className="sp-top">
            <label className="sp-search">
              <SearchLg className="size-5 shrink-0 text-tertiary" aria-hidden />
              <input type="search" placeholder="Search players' filters, e.g. ranger, waystone…" aria-label="Search players' filters" value={search} onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") update({ q: search.trim() }); }} />
            </label>
            <Picker label="Class" value={q.class ?? ""} placeholder="All classes" onChange={(v) => update({ class: v })}
              options={[{ value: "Any", label: "Made for every class" }, ...Object.keys(CLASSES).map((c) => ({ value: c, label: c })), ...CLASSES_SOON.map((c) => ({ value: c, label: c, hint: SOON_TEXT, disabled: true }))]} />
            <Picker label="Purpose" value={q.purpose ?? ""} placeholder="Any purpose" onChange={(v) => update({ purpose: v })} options={Object.entries(PURPOSES).map(([v, l]) => ({ value: v, label: l }))} />
          </div>
          <div className="sp-foot">
            <div className="flex flex-wrap items-center gap-2">
              <Picker label="Strictness" value={q.strictness ?? ""} placeholder="Any strictness" onChange={(v) => update({ strictness: v })} options={STRICTNESS.map((s) => ({ value: s, label: STRICTNESS_NAMES[s] }))} />
              <Picker label="Kind" value={q.kind ?? ""} options={KINDS} placeholder="Filters" onChange={(v) => update({ kind: v })} />
              <Picker label="Sort by" value={q.sort === "top" ? "" : (q.sort ?? "")} placeholder="Top rated and popular" onChange={(v) => update({ sort: v })} options={SORTS} />
            </div>
            {narrowed && <Button size="sm" color="tertiary" onClick={clearPlayers}>Clear</Button>}
          </div>
        </div>
        {state.status === "error" && (
          <ErrorPanel title="The list didn't load" actions={<Button size="md" color="secondary" onClick={() => update({})}>Try again</Button>}>
            <p>{state.error} Nothing you picked is lost; your search and choices are still set.</p>
          </ErrorPanel>
        )}
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" aria-busy={state.status === "loading"}>
          {state.status === "loading" && Array.from({ length: 3 }, (_, i) => <FilterCardSkeleton key={i} />)}
          {state.status === "ready" && state.items.map((f) => <FilterCard key={f.id} f={f} href={filterHref(f)} skin={skin} previewing={picked?.id === f.id}
            onPreview={() => pick(picked?.id === f.id ? null : f)} onDownload={() => void downloadInLook(f, skin)} />)}
        </div>
        {state.status === "ready" && state.items.length === 0 && (
          <EmptyPanel
            title={narrowed ? "No shared filters match" : "No player has shared a filter yet"}
            actions={<>
              {narrowed && <Button color="secondary" onClick={clearPlayers}>Clear the search</Button>}
              <Button href="/editor">Make a filter</Button>
            </>}
          >
            <p>{narrowed ? "Try fewer choices or another search." : "Make yours in the editor and publish it: it could be the first one here."}</p>
          </EmptyPanel>
        )}
        {state.status === "ready" && (page > 0 || state.more) && (
          <nav aria-label="Pages" className="flex items-center justify-between border-t border-secondary pt-4">
            <Button color="secondary" isDisabled={page === 0} onClick={() => goToPage(page - 1)}>Previous</Button>
            <span className="text-md text-tertiary" aria-current="page">{pageLabel}</span>
            <Button color="secondary" isDisabled={!state.more} onClick={() => goToPage(page + 1)}>Next</Button>
          </nav>
        )}
      </Section>
      <FilterDirectory last />
    </SiteShell>
  );
}
