/** /charts: top 10 overall, trending, per class and per purpose (computed by the cron, cached). */
import { useEffect, useState } from "react";
import { CLASS_NAMES, PURPOSES } from "@shared/lists";
import { TierListBoard, type FilterCardData } from "@/components/poe2/community";
import { Button } from "@/components/base/buttons/button";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { Skeleton } from "@/components/poe2/states";
import { Tab, TabList, TabPanel, Tabs } from "@/components/application/tabs/tabs";
import { api, filterHref } from "@/lib/api";

export default function Charts() {
  const [data, setData] = useState<{ updatedAt: number | null; charts: Record<string, FilterCardData[]> } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<"class" | "purpose">("class");
  useEffect(() => {
    api<{ updatedAt: number | null; charts: Record<string, FilterCardData[]> }>("/api/charts").then(setData).catch((e: Error) => setErr(e.message));
  }, []);
  const c = data?.charts ?? {};
  return (
    <SiteShell active="/charts">
      <PageHeader
        kicker="Most loved by players"
        title="Top lists"
        lead="The most downloaded and best rated filters. Ratings count once a filter has at least 3, so a single vote can't top a list. Updated about every hour."
        actions={<Button size="lg" color="secondary" href="/filters">Browse all filters</Button>}
      />
      {err && (
        <Section label="Error">
          <Panel tone="error" role="alert"><p className="text-md text-secondary">{err}</p></Panel>
        </Section>
      )}
      <Section title="Overall" lead="The ten filters players pick most, and the ones climbing fastest this week.">
        {!data && !err ? (
          <div className="flex flex-col gap-4">{[0, 1].map((i) => <Skeleton key={i} className="h-64" label={i === 0 ? "Loading the lists" : undefined} />)}</div>
        ) : data && (
          <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            <TierListBoard title="Top 10 overall" items={c.top ?? []} hrefOf={filterHref} />
            <TierListBoard title="Trending this week" items={c.trending ?? []} hrefOf={filterHref} />
          </div>
        )}
      </Section>
      {data && (
        <Section
          last
          title={tab === "class" ? "By class" : "By purpose"}
          lead={tab === "class" ? "The best filters made for each class." : "The best filters for each way of playing."}
        >
          <Tabs className="items-center gap-4" selectedKey={tab} onSelectionChange={(k) => setTab(k as "class" | "purpose")}>
            <TabList type="button-border" className="flex-wrap justify-center" items={[{ id: "class", label: "By class" }, { id: "purpose", label: "By purpose" }]}>{(t) => <Tab {...t} />}</TabList>
          <TabPanel id={tab} className="grid w-full gap-4 md:grid-cols-2 xl:grid-cols-3">
            {tab === "class"
              ? CLASS_NAMES.map((k) => <TierListBoard key={k} title={k} items={c[`class:${k}`] ?? []} hrefOf={filterHref} quietEmpty />)
              : Object.entries(PURPOSES).map(([k, l]) => <TierListBoard key={k} title={l} items={c[`purpose:${k}`] ?? []} hrefOf={filterHref} quietEmpty />)}
          </TabPanel>
          </Tabs>
          {data.updatedAt && <p className="text-center text-sm text-tertiary">Last updated {new Date(data.updatedAt * 1000).toLocaleString()}.</p>}
        </Section>
      )}
    </SiteShell>
  );
}
