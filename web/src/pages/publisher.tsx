/** /p/<id>: a creator page: avatar, "Name #tag", bio, links, numbers, and their published filters. */
import { useEffect, useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { FilterCard, FilterCardSkeleton, type FilterCardData } from "@/components/poe2/community";
import { PublisherAvatar, PublisherLinks, StatPlates } from "@/components/poe2/publisher";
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
  const fs = data?.filters ?? [];
  const downloads = fs.reduce((n, f) => n + f.downloads, 0);
  const votes = fs.reduce((n, f) => n + (f.rating ? f.ratingCount : 0), 0);
  const avg = votes ? fs.reduce((n, f) => n + (f.rating ?? 0) * (f.rating ? f.ratingCount : 0), 0) / votes : null;
  return (
    <SiteShell active="/filters">
      {data ? (
        <PageHeader
          back={{ href: "/filters", label: "Community filters" }}
          kicker="Filter maker"
          title={<span className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3"><PublisherAvatar avatar={data.publisher.avatar} seed={data.publisher.id} size={72} /><span>{data.publisher.displayName} <span className="text-tertiary">#{data.publisher.tag}</span></span></span>}
          lead={data.publisher.bio ? <span className="whitespace-pre-line">{data.publisher.bio}</span> : `Publishing filters on poe2filters.com since ${new Date(data.publisher.since * 1000).toLocaleDateString()}.`}
        >
          <PublisherLinks links={data.publisher.links} />
        </PageHeader>
      ) : (
        <div className="w-full border-b border-secondary px-4 py-12 md:px-8"><Skeleton className="h-28" label="Loading the profile" /></div>
      )}
      {data && (
        <Section label="Numbers">
          <StatPlates items={[
            { label: "Filters", value: fs.length.toLocaleString() },
            { label: "Downloads", value: downloads.toLocaleString() },
            { label: "Average rating", value: avg ? <span className="flex items-baseline gap-2">{avg.toFixed(1)}<span className="text-sm text-tertiary">from {votes.toLocaleString()}</span></span> : <span className="text-tertiary">None yet</span> },
            { label: "Publishing since", value: new Date(data.publisher.since * 1000).toLocaleDateString(undefined, { month: "short", year: "numeric" }) },
          ]} />
        </Section>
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
