/**
 * /filters: find a filter. A search box with instant results, then a panel of collapsible groups
 * (class and purpose; look and mood; sounds; popularity), active choices as removable
 * chips, a link to share the search and saved searches. Every choice lives in the URL.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, Link01, SearchLg, Star01, XClose } from "@untitledui/icons";
import { CLASSES, PURPOSES, STRICTNESS, STRICTNESS_NAMES } from "@shared/lists";
import { Button } from "@/components/base/buttons/button";
import { EmptyPanel, ErrorPanel } from "@/components/poe2/states";
import { FilterCard, FilterCardSkeleton, type FilterCardData } from "@/components/poe2/community";
import { PageHeader, Section, SiteShell } from "@/components/site-shell";
import { ChipChoice, Picker, SearchRow, SearchSection, type PickOption } from "@/components/poe2/search-panel";
import { api, filterHref } from "@/lib/api";
import { FiltersPreview, LOOK_OPTIONS, downloadInLook } from "@/components/poe2/filters-preview";
import { FAMILIES, SOUND_PACKS, TEMPLATES } from "@filter/template";
import { LaunchBanner } from "@/components/poe2/launch-banner";

const SORTS = [
  { label: "Top rated & popular", value: "top" },
  { label: "Trending this week", value: "trending" },
  { label: "Newest", value: "new" },
  { label: "Recently updated", value: "updated" },
  { label: "Most downloaded", value: "downloads" },
  { label: "Best rated", value: "rating" },
];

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

const SOURCES: PickOption[] = [{ value: "neversink", label: "NeverSink" }, { value: "poe2filters", label: "By poe2filters.com" }, { value: "community", label: "Shared by players" }];
const KINDS: PickOption[] = [{ value: "skin", label: "Skins (looks only)" }, { value: "all", label: "Filters and skins" }];
const LOOKS: PickOption[] = LOOK_OPTIONS;
const LOOK_NAME: Record<string, string> = Object.fromEntries(LOOKS.map((l) => [l.value, l.label]));
/** Moods: the look families first, then a few of the looks' own tags. */
const MOODS: [string, string][] = [
  ["exclusive", "Exclusive looks"], ["dark", "Dark"], ["bright", "Bright"], ["vivid", "Neon and vivid"], ["natural", "Earthy"], ["quiet", "Calm and quiet"], ["loud", "Loud and bold"],
  ["accessible", "Easy to see"], ["color-blind", "Color-blind safe"], ["high-contrast", "High contrast"], ["large labels", "Big labels"],
  ["minimal", "Minimal"], ["warm", "Warm"], ["cool", "Cool"], ["apps", "Famous themes"], ["games", "Game genres"],
].filter(([m]) => FAMILIES.some((f) => f.id === m) || TEMPLATES.some((t) => t.tags.includes(m))) as [string, string][];
const MOOD_NAME = Object.fromEntries(MOODS);
const LOUDNESS: PickOption[] = [{ value: "off", label: "No sounds" }, { value: "quiet", label: "Quiet" }, { value: "normal", label: "Normal" }, { value: "loud", label: "Loud" }];
const PACKS: PickOption[] = SOUND_PACKS.map((p) => ({ value: p.id, label: p.name, hint: p.text }));
const ECONOMY: PickOption[] = [{ value: "live", label: "Live prices" }, { value: "hardcore", label: "Hardcore prices" }, { value: "neversink", label: "NeverSink's tiers" }];
const RATINGS: PickOption[] = [{ value: "3", label: "3 stars or more" }, { value: "4", label: "4 stars or more" }, { value: "4.5", label: "4.5 stars or more" }];
const UPDATED: PickOption[] = [{ value: "7", label: "In the last week" }, { value: "30", label: "In the last month" }, { value: "90", label: "In the last 3 months" }];

/** Plain words for each choice, for the chips above the results. */
function chipLabel(k: string, v: string): string | null {
  const find = (xs: PickOption[]) => xs.find((x) => x.value === v)?.label ?? v;
  switch (k) {
    case "q": return `“${v}”`;
    case "source": return find(SOURCES);
    case "kind": return find(KINDS);
    case "class": return v === "Any" ? "Made for every class" : v;
    case "ascendancy": return v;
    case "purpose": return PURPOSES[v] ?? v;
    case "strictness": return STRICTNESS_NAMES[v as keyof typeof STRICTNESS_NAMES] ?? v;
    case "style": return `NeverSink style: ${v.charAt(0) + v.slice(1).toLowerCase()}`;
    case "look": return `Look: ${LOOK_NAME[v] ?? v}`;
    case "mood": return `Mood: ${MOOD_NAME[v] ?? v}`;
    case "loudness": return `Sounds: ${find(LOUDNESS)}`;
    case "pack": return `Sound pack: ${find(PACKS)}`;
    case "economy": return find(ECONOMY);
    case "priceRules": return "Has price rules";
    case "minRating": return find(RATINGS);
    case "updatedWithin": return `Updated ${find(UPDATED).toLowerCase()}`;
    case "sort": return v === "top" ? null : `Sorted: ${SORTS.find((s) => s.value === v)?.label ?? v}`;
    default: return null;
  }
}
const CHIP_ORDER = ["q", "source", "kind", "class", "ascendancy", "purpose", "strictness", "style", "look", "mood", "loudness", "pack", "economy", "priceRules", "minDownloads", "maxDownloads", "minRating", "updatedWithin", "sort"];

/** One-click starting points above the search: each sets a few choices at once. */
const QUICK: { label: string; hint: string; q: Record<string, string> }[] = [
  { label: "Exclusive looks", hint: "Starfall, Herald's Code, Rising Tide and Resonance: looks you'll only find here", q: { mood: "exclusive", source: "poe2filters" } },
  { label: "New to the game", hint: "Shows plenty, for your first campaign", q: { purpose: "leveling", strictness: "regular", source: "poe2filters" } },
  { label: "Campaign", hint: "Leveling filters", q: { purpose: "leveling" } },
  { label: "Maps", hint: "Mapping filters at Strict", q: { purpose: "mapping", strictness: "strict" } },
  { label: "Endgame", hint: "Late maps and farming", q: { purpose: "endgame", strictness: "very-strict" } },
  { label: "Bossing", hint: "Only the best drops, loud", q: { purpose: "bossing" } },
  { label: "Our own sounds", hint: "Filters built around our original sound packs", q: { q: "sounds", source: "poe2filters" } },
  { label: "Calm and quiet", hint: "Fewer beams, softer sounds", q: { mood: "quiet" } },
  { label: "Easy to see", hint: "Color-blind safe, high contrast, big labels", q: { mood: "accessible" } },
  { label: "NeverSink's own", hint: "NeverSink's filters, unchanged", q: { source: "neversink" } },
];

const SAVED = "poe2f.savedSearches";
type Saved = { name: string; query: string };
const readSaved = (): Saved[] => { try { return JSON.parse(localStorage.getItem(SAVED) || "[]"); } catch { return []; } };

export default function Filters() {
  const [q, update] = useQueryState();
  const [search, setSearch] = useState(q.q ?? "");
  const [state, setState] = useState<{ status: "loading" | "ready" | "error"; items: FilterCardData[]; more: boolean; total?: number; pages?: number; error?: string }>({ status: "loading", items: [], more: false });
  // The address counts pages from 1, like the page says; the API counts from 0.
  const page = Math.max(0, Math.floor(Number(q.page) || 1) - 1);
  const goToPage = (n: number) => update({ page: n > 0 ? String(n + 1) : "" });
  const [saved, setSaved] = useState<Saved[]>(readSaved);
  const [note, setNote] = useState("");

  // Instant results: the search box updates the list a moment after typing stops.
  const typing = useRef<number | undefined>(undefined);
  useEffect(() => {
    window.clearTimeout(typing.current);
    if ((q.q ?? "") === search.trim()) return;
    typing.current = window.setTimeout(() => update({ q: search.trim() }), 300);
    return () => window.clearTimeout(typing.current);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setState((s) => ({ ...s, status: "loading" }));
    const { skin: _skin, ...listQ } = q;
    const params = new URLSearchParams({ ...listQ, kind: q.kind ?? "filter" });
    if (page > 0) params.set("page", String(page)); else params.delete("page");
    let gone = false;
    api<{ items: FilterCardData[]; more: boolean; total?: number; pages?: number }>(`/api/filters?${params}`)
      .then((r) => { if (!gone) setState({ status: "ready", items: r.items, more: r.more, total: r.total, pages: r.pages }); })
      .catch((e: Error) => { if (!gone) setState({ status: "error", items: [], more: false, error: e.message }); });
    return () => { gone = true; };
  }, [JSON.stringify({ ...q, skin: undefined })]); // eslint-disable-line react-hooks/exhaustive-deps

  // The preview: the player's own filter, or one picked from the list; and a look to show them all in.
  const [picked, setPicked] = useState<FilterCardData | null>(null);
  const skin = q.skin ?? "";
  const setSkin = (v: string) => update({ skin: v, page: q.page ?? "" });
  const previewRef = useRef<HTMLDivElement>(null);
  // The list comes first; the preview opens above it when a filter is previewed (or a look is picked).
  const [previewOpen, setPreviewOpen] = useState(() => !!q.skin);
  const scrollToPreview = useRef(false);
  const pick = (f: FilterCardData | null) => { setPicked(f); if (f) { setPreviewOpen(true); scrollToPreview.current = true; } };
  useEffect(() => {
    if (previewOpen && scrollToPreview.current) { scrollToPreview.current = false; previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }
  }, [previewOpen, picked]);
  const closePreview = () => { setPicked(null); setPreviewOpen(false); if (q.skin) update({ skin: "", page: q.page ?? "" }); };

  const cls = q.class ?? "";
  const count = (...ks: string[]) => ks.filter((k) => q[k]).length;
  const chips = CHIP_ORDER.filter((k) => q[k]).map((k) => [k, chipLabel(k, q[k])] as const).filter(([, l]) => l);
  const clearAll = () => { setSearch(""); update(Object.fromEntries(CHIP_ORDER.map((k) => [k, ""]))); };
  const pageLabel = `Page ${page + 1}${state.pages ? ` of ${Math.max(state.pages, page + 1)}` : ""}`;
  const queryString = useMemo(() => { const x = { ...q }; delete x.page; return new URLSearchParams(x).toString(); }, [q]);
  const flash = (t: string) => { setNote(t); window.setTimeout(() => setNote(""), 2500); };
  const share = async () => {
    const url = `${location.origin}/filters${queryString ? `?${queryString}` : ""}`;
    try { await navigator.clipboard.writeText(url); flash("Link copied. Anyone who opens it sees this search."); } catch { flash(url); }
  };
  const save = () => {
    if (!queryString) return flash("Pick something first, then save the search.");
    const name = chips.map(([, l]) => l).slice(0, 3).join(" · ") || "My search";
    const next = [{ name, query: queryString }, ...saved.filter((s) => s.query !== queryString)].slice(0, 8);
    setSaved(next);
    try { localStorage.setItem(SAVED, JSON.stringify(next)); } catch { /* private mode */ }
    flash("Saved in this browser.");
  };
  const unsave = (query: string) => {
    const next = saved.filter((s) => s.query !== query);
    setSaved(next);
    try { localStorage.setItem(SAVED, JSON.stringify(next)); } catch { /* private mode */ }
  };
  const open = (query: string) => {
    const x = Object.fromEntries(new URLSearchParams(query));
    setSearch(x.q ?? "");
    update({ ...Object.fromEntries(CHIP_ORDER.map((k) => [k, ""])), ...x });
  };

  return (
    <SiteShell active="/filters">
      <PageHeader
        kicker="Pick one to start from"
        title="Filters"
        lead="Pick a filter for your class and the way you play. Every one is kept up to date automatically and shows exactly what it changes."
        actions={<Button size="lg" href="/editor">Make your own</Button>}
      >
        <p className="text-sm text-tertiary">On PlayStation or Xbox? <a className="underline hover:text-secondary" href="/console">How to put a filter on your account</a></p>
        <LaunchBanner />
      </PageHeader>
      <Section title="Find a filter" lead="Type to search names, authors, build tags and items. Narrow it down by class, look, mood, sounds, prices and popularity. Results update as you go.">
        <div className="mb-4 flex flex-col items-center gap-3" aria-label="Quick picks">
          <div className="flex flex-wrap justify-center gap-2">
            {QUICK.map((k) => {
              const on = Object.entries(k.q).every(([a, b]) => q[a] === b) && CHIP_ORDER.filter((c) => q[c] && c !== "sort").length === Object.keys(k.q).length;
              return (
                <Button key={k.label} size="sm" color={on ? "primary" : "secondary"} aria-pressed={on} aria-label={`${k.label}: ${k.hint}`}
                  onClick={() => { setSearch(on ? "" : (k.q.q ?? "")); update({ ...Object.fromEntries(CHIP_ORDER.map((c) => [c, ""])), ...(on ? {} : k.q) }); }}>{k.label}</Button>
              );
            })}
          </div>
          <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Your class">
            <span className="sp-label-inline self-center">Your class</span>
            {Object.keys(CLASSES).map((c) => (
              <Button key={c} size="sm" color={q.class === c ? "primary" : "tertiary"} aria-pressed={q.class === c} onClick={() => update({ class: q.class === c ? "" : c, ascendancy: "" })}>{c}</Button>
            ))}
          </div>
          {CLASSES[cls] && (
            <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Your ascendancy">
              <span className="sp-label-inline self-center">Ascendancy</span>
              {CLASSES[cls].map((a) => (
                <Button key={a} size="sm" color={q.ascendancy === a ? "primary" : "tertiary"} aria-pressed={q.ascendancy === a} onClick={() => update({ ascendancy: q.ascendancy === a ? "" : a })}>{a}</Button>
              ))}
            </div>
          )}
        </div>
        <div className="sp-panel" role="search">
          <div className="sp-top">
            <label className="sp-search">
              <SearchLg className="size-5 shrink-0 text-tertiary" aria-hidden />
              <input type="search" placeholder="Search filters, e.g. dark, ranger, waystone…" aria-label="Search filters" value={search} onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") update({ q: search.trim() }); }} />
            </label>
            <Picker label="Made by" value={q.source ?? ""} options={SOURCES} placeholder="Made by anyone" onChange={(v) => update({ source: v })} />
            <Picker label="Kind" value={q.kind ?? ""} options={KINDS} placeholder="Filters" onChange={(v) => update({ kind: v })} />
          </div>
          {saved.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 px-3 pt-3" aria-label="Saved searches">
              <span className="sp-label-inline">Saved</span>
              {saved.map((s) => (
                <span key={s.query} className="sp-saved">
                  <button type="button" onClick={() => open(s.query)} title="Open this search">{s.name}</button>
                  <button type="button" onClick={() => unsave(s.query)} aria-label={`Forget the search ${s.name}`}><XClose className="size-3.5" aria-hidden /></button>
                </span>
              ))}
            </div>
          )}
          <div className="sp-groups">
            <div className="sp-col">
              <SearchSection id="who" title="Class and purpose" defaultOpen count={count("class", "ascendancy", "purpose", "strictness")}>
                <SearchRow label="Class">
                  <Picker label="Class" value={cls} placeholder="All classes" onChange={(v) => update({ class: v, ascendancy: "" })}
                    options={[{ value: "Any", label: "Made for every class" }, ...Object.keys(CLASSES).map((c) => ({ value: c, label: c }))]} />
                </SearchRow>
                <SearchRow label="Ascendancy">
                  <Picker label="Ascendancy" value={q.ascendancy ?? ""} disabled={!CLASSES[cls]} placeholder={CLASSES[cls] ? "Any" : "Pick a class first"} onChange={(v) => update({ ascendancy: v })}
                    options={(CLASSES[cls] ?? []).map((a) => ({ value: a, label: a }))} />
                </SearchRow>
                <SearchRow label="Purpose">
                  <Picker label="Purpose" value={q.purpose ?? ""} placeholder="Any purpose" onChange={(v) => update({ purpose: v })} options={Object.entries(PURPOSES).map(([v, l]) => ({ value: v, label: l }))} />
                </SearchRow>
                <SearchRow label="Strictness">
                  <Picker label="Strictness" value={q.strictness ?? ""} onChange={(v) => update({ strictness: v })} options={STRICTNESS.map((s) => ({ value: s, label: STRICTNESS_NAMES[s] }))} />
                </SearchRow>
              </SearchSection>
              <SearchSection id="sounds" title="Sounds" count={count("loudness", "pack")}>
                <SearchRow label="How loud">
                  <Picker label="How loud" value={q.loudness ?? ""} onChange={(v) => update({ loudness: v })} options={LOUDNESS} />
                </SearchRow>
                <SearchRow label="Sound pack">
                  <Picker label="Sound pack" value={q.pack ?? ""} onChange={(v) => update({ pack: v })} options={PACKS} />
                </SearchRow>
              </SearchSection>
            </div>
            <div className="sp-col">
              <SearchSection id="look" title="Look and mood" count={count("look", "mood")}>
                <SearchRow label="Mood" wide>
                  <ChipChoice label="Mood" value={q.mood ?? ""} options={MOODS} onChange={(v) => update({ mood: v })} />
                </SearchRow>
                <SearchRow label="Look">
                  <Picker label="Look" value={q.look ?? ""} placeholder="Any look" onChange={(v) => update({ look: v })} options={LOOKS} />
                </SearchRow>
              </SearchSection>
              <SearchSection id="popular" title="Popularity" count={count("minDownloads", "maxDownloads", "minRating", "updatedWithin")}>
                <SearchRow label="Rating">
                  <Picker label="Rating" value={q.minRating ?? ""} onChange={(v) => update({ minRating: v })} options={RATINGS} />
                </SearchRow>
                <SearchRow label="Updated">
                  <Picker label="Updated" value={q.updatedWithin ?? ""} placeholder="Any time" onChange={(v) => update({ updatedWithin: v })} options={UPDATED} />
                </SearchRow>
              </SearchSection>
            </div>
          </div>
          <div className="sp-foot">
            <div className="flex items-center gap-2">
              <span className="sp-label-inline">Sort by</span>
              <Picker label="Sort by" value={q.sort === "top" ? "" : (q.sort ?? "")} placeholder="Top rated and popular" onChange={(v) => update({ sort: v })} options={SORTS.filter((s) => s.value !== "top")} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {note && <span className="text-sm text-tertiary" role="status">{note}</span>}
              <Button size="sm" color="secondary" iconLeading={Star01} onClick={save}>Save search</Button>
              <Button size="sm" color="secondary" iconLeading={Link01} onClick={share}>Copy link</Button>
              <Button size="sm" color="tertiary" onClick={clearAll}>Clear</Button>
            </div>
          </div>
        </div>
      </Section>

      {previewOpen && (
        <Section title="Preview" lead="Your own filter from the editor, with your changes, or any filter from the list. Pick a look to see every filter in it, and download them in that look."
          actions={<Button size="sm" color="secondary" iconLeading={XClose} onClick={closePreview}>Close the preview</Button>}>
          <div ref={previewRef} className="scroll-mt-24">
            <FiltersPreview picked={picked} onPick={pick} skin={skin} onSkin={setSkin} />
          </div>
        </Section>
      )}

      <Section last title={(q.kind ?? "filter") === "skin" ? "Skins" : "Filters"}
        lead={state.status === "ready" ? `${pageLabel}${state.items.length ? `, ${state.total ?? `${state.items.length}${state.more ? "+" : ""}`} found` : ""}. Press Preview on any filter to see its loot as in game.` : "Loading the list…"}
        actions={!previewOpen && <Button size="sm" color="secondary" iconLeading={Eye} onClick={() => setPreviewOpen(true)}>Preview your own filter</Button>}>
        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Your choices">
            {chips.map(([k, l]) => (
              <button key={k} type="button" className="sp-active" onClick={() => { if (k === "q") setSearch(""); update(k === "minDownloads" || k === "maxDownloads" ? { [k]: "" } : { [k]: "", ...(k === "class" ? { ascendancy: "" } : {}) }); }} aria-label={`Remove ${l}`}>
                {l}<XClose className="size-3.5" aria-hidden />
              </button>
            ))}
            {chips.length > 1 && <button type="button" className="sp-active sp-active-clear" onClick={clearAll}>Clear all</button>}
          </div>
        )}
        {state.status === "error" && (
          <ErrorPanel title="The list didn't load" actions={<Button size="md" color="secondary" onClick={() => update({})}>Try again</Button>}>
            <p>{state.error} Nothing you picked is lost; your search and choices are still set.</p>
          </ErrorPanel>
        )}
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" aria-busy={state.status === "loading"}>
          {state.status === "loading" && Array.from({ length: 8 }, (_, i) => <FilterCardSkeleton key={i} />)}
          {state.status === "ready" && state.items.map((f) => <FilterCard key={f.id} f={f} href={filterHref(f)} skin={skin} previewing={picked?.id === f.id}
            onPreview={() => pick(picked?.id === f.id ? null : f)} onDownload={() => void downloadInLook(f, skin)} />)}
        </div>
        {state.status === "ready" && state.items.length === 0 && (
          <EmptyPanel
            title="No filters match"
            actions={<>
              <Button color="secondary" onClick={clearAll}>Clear filters</Button>
              <Button href="/editor">Make a filter</Button>
            </>}
          >
            <p>Try fewer choices or another search. Or make the first one and share it.</p>
          </EmptyPanel>
        )}
        {state.status === "ready" && (page > 0 || state.items.length > 0) && (
          <nav aria-label="Pages" className="flex items-center justify-between border-t border-secondary pt-4">
            <Button color="secondary" isDisabled={page === 0} onClick={() => goToPage(page - 1)}>Previous</Button>
            <span className="text-md text-tertiary" aria-current="page">{pageLabel}</span>
            <Button color="secondary" isDisabled={!state.more} onClick={() => goToPage(page + 1)}>Next</Button>
          </nav>
        )}
      </Section>
    </SiteShell>
  );
}
