/** Plain links to every filter page the site makes itself (public/app/data/filter-pages.json,
 *  written at build time by cloud/scripts/prerender.mjs). They're how search engines and players
 *  reach those pages without the sitemap: the cards on /filters open a panel, not a page. */
import { useEffect, useState } from "react";
import { Section } from "@/components/site-shell";

export interface FilterPageLink { id: string; name: string; group: string; main?: boolean }

let loading: Promise<FilterPageLink[]> | null = null;
const load = () =>
  (loading ??= fetch("/app/data/filter-pages.json")
    .then((r) => (r.ok ? (r.json() as Promise<FilterPageLink[]>) : []))
    .catch(() => []));

export function useFilterPages(): FilterPageLink[] {
  const [list, setList] = useState<FilterPageLink[]>([]);
  useEffect(() => {
    let gone = false;
    void load().then((l) => { if (!gone) setList(l); });
    return () => { gone = true; };
  }, []);
  return list;
}

const ORDER = ["Classes", "Ascendancies", "More filters"];

/** The groups in page order: looks first (as listed), then classes, ascendancies and the rest. */
export function groupPages(list: FilterPageLink[]): [string, FilterPageLink[]][] {
  const groups = new Map<string, FilterPageLink[]>();
  for (const f of list) groups.set(f.group, [...(groups.get(f.group) ?? []), f]);
  return [...groups].sort(([a], [b]) => (ORDER.indexOf(a) + 1 || 0) - (ORDER.indexOf(b) + 1 || 0));
}

/** The foot of /filters: every filter page, by look, class and ascendancy. */
export function FilterDirectory({ last }: { last?: boolean }) {
  const list = useFilterPages();
  if (!list.length) return null;
  return (
    <Section last={last} title="Every filter page" lead="Each filter made by PoE2 Filters has its own page with a preview, what it changes and its download.">
      <details className="p2-plate rounded-xl border bg-secondary p-5">
        <summary className="cursor-pointer text-md font-semibold text-primary">Show all {list.length} filters</summary>
        <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {groupPages(list).map(([group, items]) => (
            <div key={group}>
              <h3 className="font-display text-md text-primary">{group}</h3>
              <ul className="mt-1 flex flex-col gap-0.5">
                {items.map((f) => (
                  <li key={f.id}><a className="text-sm text-secondary underline-offset-2 hover:text-brand-secondary hover:underline" href={`/f/${f.id}`}>{f.name}</a></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </Section>
  );
}

/** On a filter page made by the site: the other filters of the same look (or class, ascendancy...). */
export function RelatedFilterLinks({ id }: { id: string }) {
  const list = useFilterPages();
  const me = list.find((f) => f.id === id);
  if (!me) return null;
  const others = list.filter((f) => f.group === me.group && f.id !== id);
  if (!others.length) return null;
  const label = ORDER.includes(me.group) ? `More ${me.group === "More filters" ? "filters" : me.group.toLowerCase()}` : `${me.group} at other strictness levels`;
  return (
    <nav aria-label={label} className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-tertiary">
      <span>{label}:</span>
      {others.slice(0, 24).map((f) => <a key={f.id} className="text-secondary underline underline-offset-2 hover:text-brand-secondary" href={`/f/${f.id}`}>{f.name}</a>)}
      <a className="text-secondary underline underline-offset-2 hover:text-brand-secondary" href="/filters">All filters</a>
    </nav>
  );
}
