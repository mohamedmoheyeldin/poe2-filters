/** /p/<id>: a creator page: avatar, "Name #tag", and their published filters. */
import { useEffect, useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { FilterCard, FilterCardSkeleton, type FilterCardData } from "@/components/poe2/community";
import { PublisherAvatar } from "@/components/poe2/publisher";
import { SiteShell } from "@/components/site-shell";
import { api, filterHref } from "@/lib/api";
import type { Publisher } from "@/lib/publisher";

export default function PublisherPage() {
  const id = decodeURIComponent(location.pathname.split("/")[2] ?? "");
  const [data, setData] = useState<{ publisher: Publisher & { since: number }; filters: FilterCardData[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api<{ publisher: Publisher & { since: number }; filters: FilterCardData[] }>(`/api/publishers/${encodeURIComponent(id)}`)
      .then((d) => {
        setData(d);
        document.title = `${d.publisher.displayName} #${d.publisher.tag} - PoE2 Filters - Path of Exile 2 Custom Loot Filter Generator`;
      })
      .catch((e: Error) => setErr(e.message));
  }, [id]);

  if (err) {
    return (
      <SiteShell active="/filters">
        <div className="mx-auto max-w-xl px-6 py-24 text-center">
          <h1 className="font-display text-display-xs text-primary">Publisher not found</h1>
          <p className="mt-2 text-tertiary">{err}</p>
          <Button className="mt-6" href="/filters">Browse filters</Button>
        </div>
      </SiteShell>
    );
  }
  return (
    <SiteShell active="/filters">
      <div className="flex w-full flex-col gap-8 px-4 py-8 md:px-8" aria-busy={!data}>
        <a href="/filters" className="text-sm text-tertiary hover:text-secondary">← Community filters</a>
        {data && (
          <div className="flex items-center gap-5 border-b border-secondary pb-6">
            <PublisherAvatar avatar={data.publisher.avatar} seed={data.publisher.id} size={84} />
            <div>
              <h1 className="font-display text-display-sm text-primary">{data.publisher.displayName} <span className="text-tertiary">#{data.publisher.tag}</span></h1>
              <p className="text-md text-tertiary">
                Publishing since {new Date(data.publisher.since * 1000).toLocaleDateString()} · {data.filters.length} {data.filters.length === 1 ? "filter" : "filters"}
              </p>
            </div>
          </div>
        )}
        <div className="flex flex-col gap-4">
          {!data ? Array.from({ length: 3 }, (_, i) => <FilterCardSkeleton key={i} />)
            : data.filters.map((f) => <FilterCard key={f.id} f={f} href={filterHref(f)} />)}
        </div>
        {data && !data.filters.length && <p className="text-tertiary">No filters published yet.</p>}
      </div>
    </SiteShell>
  );
}
