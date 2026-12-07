/** /filters: browse community filters by class, ascendancy, purpose, strictness; search; sort; pages. */
import { useEffect, useState } from "react";
import { FilterLines, SearchLg } from "@untitledui/icons";
import { CLASSES, PURPOSES, STRICTNESS, STRICTNESS_NAMES } from "@shared/lists";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { NativeSelect } from "@/components/base/select/select-native";
import { EmptyState } from "@/components/application/empty-state/empty-state";
import { FilterCard, FilterCardSkeleton, type FilterCardData } from "@/components/poe2/community";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { api, filterHref } from "@/lib/api";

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

export default function Filters() {
  const [q, update] = useQueryState();
  const [search, setSearch] = useState(q.q ?? "");
  const [state, setState] = useState<{ status: "loading" | "ready" | "error"; items: FilterCardData[]; more: boolean; error?: string }>({ status: "loading", items: [], more: false });
  const page = Number(q.page) || 0;

  useEffect(() => {
    setState((s) => ({ ...s, status: "loading" }));
    const params = new URLSearchParams({ ...q, kind: q.kind ?? "filter" });
    api<{ items: FilterCardData[]; more: boolean }>(`/api/filters?${params}`)
      .then((r) => setState({ status: "ready", items: r.items, more: r.more }))
      .catch((e: Error) => setState({ status: "error", items: [], more: false, error: e.message }));
  }, [JSON.stringify(q)]);

  const cls = q.class ?? "";
  const narrowed = ["class", "ascendancy", "purpose", "strictness", "style"].filter((k) => q[k]).length + (q.sort && q.sort !== "top" ? 1 : 0);
  const [more, setMore] = useState(false);
  return (
    <SiteShell active="/filters">
      <PageHeader
        kicker="Pick one to start from"
        title="Filters"
        lead="Every NeverSink filter, custom filters made by poe2filters.com for each class and way of playing, and filters shared by players. All kept up to date automatically, and every one shows exactly what it changes."
        actions={<Button size="lg" href="/editor">Make your own</Button>}
      />
      <Section title="Find a filter" lead="Search by name, author, build tag or item, then narrow it down by class, purpose and strictness.">
        <form
          className="flex flex-col gap-3 md:flex-row md:items-end"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: search.trim() });
          }}
        >
          <div className="flex-1">
            <Input label="Search" icon={SearchLg} placeholder="Name, author, build tag or item (e.g. waystone)" value={search} onChange={setSearch} />
          </div>
          <Button type="submit" color="secondary" iconLeading={FilterLines}>Search</Button>
        </form>
        <Panel>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 md:flex-wrap md:overflow-visible md:pb-0 [&>*]:shrink-0" role="group" aria-label="Where from">
            {[["", "All"], ["neversink", "NeverSink"], ["poe2filters", "By poe2filters.com"], ["community", "Shared by players"]].map(([v, l]) => (
              <Button key={v || "all"} size="md" color={(q.source ?? "") === v ? "primary" : "secondary"} onClick={() => update({ source: v })} aria-pressed={(q.source ?? "") === v}>{l}</Button>
            ))}
            <span className="mx-1 w-px self-stretch bg-[var(--color-border-secondary)]" aria-hidden />
            {[["filter", "Filters"], ["skin", "Skins (looks only)"]].map(([v, l]) => (
              <Button key={v} size="md" color={(q.kind ?? "filter") === v ? "primary" : "secondary"} onClick={() => update({ kind: v === "filter" ? "" : v })} aria-pressed={(q.kind ?? "filter") === v}>{l}</Button>
            ))}
          </div>
          {q.style && (
            <div><Button size="sm" color="secondary" onClick={() => update({ style: "" })} aria-label="Remove the style choice">NeverSink style: {q.style.charAt(0) + q.style.slice(1).toLowerCase()} ✕</Button></div>
          )}
          <button type="button" aria-expanded={more} aria-controls="filter-options" onClick={() => setMore(!more)}
            className="flex items-center justify-between rounded-lg border border-secondary px-3 py-2 text-md text-secondary outline-focus-ring focus-visible:outline-2 md:hidden">
            <span>More options{narrowed ? ` (${narrowed} set)` : ""}</span>
            <span aria-hidden>{more ? "▴" : "▾"}</span>
          </button>
          <div id="filter-options" className={`${more ? "grid" : "hidden"} gap-3 sm:grid-cols-2 md:grid xl:grid-cols-5`}>
            <NativeSelect label="Class" value={cls} onChange={(e) => update({ class: e.target.value, ascendancy: "" })} options={[{ label: "All classes", value: "" }, { label: "Made for every class", value: "Any" }, ...Object.keys(CLASSES).map((c) => ({ label: c, value: c }))]} />
            <NativeSelect label="Ascendancy" disabled={!CLASSES[cls]} value={q.ascendancy ?? ""} onChange={(e) => update({ ascendancy: e.target.value })} options={[{ label: "Any", value: "" }, ...(CLASSES[cls] ?? []).map((a) => ({ label: a, value: a }))]} />
            <NativeSelect label="Purpose" value={q.purpose ?? ""} onChange={(e) => update({ purpose: e.target.value })} options={[{ label: "Any purpose", value: "" }, ...Object.entries(PURPOSES).map(([v, l]) => ({ label: l, value: v }))]} />
            <NativeSelect label="Strictness" value={q.strictness ?? ""} onChange={(e) => update({ strictness: e.target.value })} options={[{ label: "Any", value: "" }, ...STRICTNESS.map((s) => ({ label: STRICTNESS_NAMES[s], value: s }))]} />
            <NativeSelect label="Sort by" value={q.sort ?? "top"} onChange={(e) => update({ sort: e.target.value })} options={SORTS} />
          </div>
        </Panel>
      </Section>

      <Section last title={(q.kind ?? "filter") === "skin" ? "Skins" : "Filters"} lead={state.status === "ready" ? `Page ${page + 1}${state.items.length ? `, ${state.items.length} shown` : ""}.` : "Loading the list…"}>
        {state.status === "error" && (
          <Panel tone="error" role="alert">
            <p className="text-md text-secondary">{state.error}</p>
            <div><Button size="md" color="secondary" onClick={() => update({})}>Try again</Button></div>
          </Panel>
        )}
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" aria-busy={state.status === "loading"}>
          {state.status === "loading" && Array.from({ length: 8 }, (_, i) => <FilterCardSkeleton key={i} />)}
          {state.status === "ready" && state.items.map((f) => <FilterCard key={f.id} f={f} href={filterHref(f)} onDownload={() => (location.href = `/download/filter/${f.id}`)} />)}
        </div>
        {state.status === "ready" && state.items.length === 0 && (
          <EmptyState size="md">
            <EmptyState.Header>
              <EmptyState.FeaturedIcon icon={SearchLg} color="gray" />
            </EmptyState.Header>
            <EmptyState.Content>
              <EmptyState.Title>No filters match</EmptyState.Title>
              <EmptyState.Description>Try fewer filters or another search. Or make the first one and share it.</EmptyState.Description>
            </EmptyState.Content>
            <EmptyState.Footer>
              <Button color="secondary" onClick={() => { setSearch(""); update({ q: "", class: "", ascendancy: "", purpose: "", strictness: "", style: "", source: "" }); }}>Clear filters</Button>
              <Button href="/editor">Make a filter</Button>
            </EmptyState.Footer>
          </EmptyState>
        )}
        {state.status === "ready" && (page > 0 || state.more) && (
          <nav aria-label="Pages" className="flex items-center justify-between border-t border-secondary pt-4">
            <Button color="secondary" isDisabled={page === 0} onClick={() => update({ page: String(page - 1) })}>Previous</Button>
            <span className="text-md text-tertiary">Page {page + 1}</span>
            <Button color="secondary" isDisabled={!state.more} onClick={() => update({ page: String(page + 1) })}>Next</Button>
          </nav>
        )}
      </Section>
    </SiteShell>
  );
}
