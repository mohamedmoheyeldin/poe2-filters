/** /p/<id>: a creator page: avatar, "Name #tag", and their published filters. */
import { useEffect, useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { FilterCard, FilterCardSkeleton, type FilterCardData } from "@/components/poe2/community";
import { PublisherAvatar } from "@/components/poe2/publisher";
import { PageHeader, Section, SiteShell } from "@/components/site-shell";
import { EmptyPanel, Skeleton } from "@/components/poe2/states";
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
        <PageHeader back={{ href: "/filters", label: "Community filters" }} title="Publisher not found" lead={err} actions={<Button size="lg" href="/filters">Browse filters</Button>} />
      </SiteShell>
    );
  }
  const count = data ? `${data.filters.length} ${data.filters.length === 1 ? "filter" : "filters"}` : "";
  return (
    <SiteShell active="/filters">
      {data ? (
        <PageHeader
          back={{ href: "/filters", label: "Community filters" }}
          kicker="Filter maker"
          title={<span className="flex flex-wrap items-center gap-x-5 gap-y-3"><PublisherAvatar avatar={data.publisher.avatar} seed={data.publisher.id} size={72} /><span>{data.publisher.displayName} <span className="text-tertiary">#{data.publisher.tag}</span></span></span>}
          lead={`Publishing since ${new Date(data.publisher.since * 1000).toLocaleDateString()} · ${count}`}
        />
      ) : (
        <div className="w-full border-b border-secondary px-4 py-12 md:px-8"><Skeleton className="h-28" label="Loading the profile" /></div>
      )}
      <Section last title="Published filters" lead={data ? `Everything ${data.publisher.displayName} has shared here.` : "Loading…"}>
        <div className="flex flex-col gap-4" aria-busy={!data}>
          {!data ? Array.from({ length: 3 }, (_, i) => <FilterCardSkeleton key={i} />)
            : data.filters.map((f) => <FilterCard key={f.id} f={f} href={filterHref(f)} />)}
        </div>
        {data && !data.filters.length && <EmptyPanel title="No filters yet"><p>{data.publisher.displayName} hasn't shared a filter here yet.</p></EmptyPanel>}
      </Section>
    </SiteShell>
  );
}
