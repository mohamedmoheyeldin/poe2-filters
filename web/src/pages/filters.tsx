/** /filters: browse community filters by class, ascendancy, purpose, strictness; search; sort; pages. */
import { useEffect, useState } from "react";
import { FilterLines, SearchLg } from "@untitledui/icons";
import { CLASSES, PURPOSES, STRICTNESS, STRICTNESS_NAMES } from "@shared/lists";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { NativeSelect } from "@/components/base/select/select-native";
import { EmptyState } from "@/components/application/empty-state/empty-state";
import { FilterCard, FilterCardSkeleton, type FilterCardData } from "@/components/poe2/community";
import { PageHeader, SiteShell } from "@/components/site-shell";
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
  return (
    <SiteShell active="/filters">
      <div className="flex w-full flex-col gap-6 px-4 py-8 md:px-8">
        <PageHeader
          title="Community filters"
          lead="Filters shared by players, built on NeverSink's filters and kept up to date automatically. Every filter shows exactly what it changes."
          actions={<Button href="/editor">Make your own</Button>}
        />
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
        <div className="flex flex-col gap-3">
          <NativeSelect label="Class" value={cls} onChange={(e) => update({ class: e.target.value, ascendancy: "" })} options={[{ label: "All classes", value: "" }, ...Object.keys(CLASSES).map((c) => ({ label: c, value: c }))]} />
          <NativeSelect label="Ascendancy" disabled={!cls} value={q.ascendancy ?? ""} onChange={(e) => update({ ascendancy: e.target.value })} options={[{ label: "Any", value: "" }, ...(CLASSES[cls] ?? []).map((a) => ({ label: a, value: a }))]} />
          <NativeSelect label="Purpose" value={q.purpose ?? ""} onChange={(e) => update({ purpose: e.target.value })} options={[{ label: "Any purpose", value: "" }, ...Object.entries(PURPOSES).map(([v, l]) => ({ label: l, value: v }))]} />
          <NativeSelect label="Strictness" value={q.strictness ?? ""} onChange={(e) => update({ strictness: e.target.value })} options={[{ label: "Any", value: "" }, ...STRICTNESS.map((s) => ({ label: STRICTNESS_NAMES[s], value: s }))]} />
          <NativeSelect label="Sort by" value={q.sort ?? "top"} onChange={(e) => update({ sort: e.target.value })} options={SORTS} />
        </div>
        <div className="flex gap-2" role="radiogroup" aria-label="Show">
          {[["filter", "Filters"], ["skin", "Skins (looks only)"]].map(([v, l]) => (
            <Button key={v} size="sm" color={(q.kind ?? "filter") === v ? "primary" : "secondary"} onClick={() => update({ kind: v === "filter" ? "" : v })} aria-pressed={(q.kind ?? "filter") === v}>{l}</Button>
          ))}
        </div>

        {state.status === "error" && (
          <div role="alert" className="rounded-lg border border-error bg-secondary p-4 text-sm text-secondary">
            {state.error} <Button size="sm" color="link-color" onClick={() => update({})}>Try again</Button>
          </div>
        )}
        <div className="flex flex-col gap-4" aria-busy={state.status === "loading"}>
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
              <Button color="secondary" onClick={() => { setSearch(""); update({ q: "", class: "", ascendancy: "", purpose: "", strictness: "" }); }}>Clear filters</Button>
              <Button href="/editor">Make a filter</Button>
            </EmptyState.Footer>
          </EmptyState>
        )}
        {state.status === "ready" && (page > 0 || state.more) && (
          <nav aria-label="Pages" className="flex items-center justify-between border-t border-secondary pt-4">
            <Button color="secondary" isDisabled={page === 0} onClick={() => update({ page: String(page - 1) })}>Previous</Button>
            <span className="text-sm text-tertiary">Page {page + 1}</span>
            <Button color="secondary" isDisabled={!state.more} onClick={() => update({ page: String(page + 1) })}>Next</Button>
          </nav>
        )}
      </div>
    </SiteShell>
  );
}
