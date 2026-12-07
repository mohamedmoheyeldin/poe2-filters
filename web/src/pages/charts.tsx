/** /charts: top 10 overall, trending, per class and per purpose (computed by the cron, cached). */
import { useEffect, useState } from "react";
import { CLASS_NAMES, PURPOSES } from "@shared/lists";
import { TierListBoard, type FilterCardData } from "@/components/poe2/community";
import { PageHeader, SiteShell } from "@/components/site-shell";
import { Tab, TabList, Tabs } from "@/components/application/tabs/tabs";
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
      <div className="flex w-full flex-col gap-6 px-4 py-8 md:px-8">
        <PageHeader
          title="Top lists"
          lead="The most downloaded and best rated filters. Ratings count once a filter has at least 3, so a single vote can't top a list. Updated about every hour."
        />
        {err && <p role="alert" className="text-sm text-error-primary">{err}</p>}
        {!data && !err && <div className="flex flex-col gap-4">{[0, 1].map((i) => <div key={i} className="h-64 animate-pulse rounded-xl bg-secondary" />)}</div>}
        {data && (
          <>
            <div className="flex flex-col gap-4">
              <TierListBoard title="Top 10 overall" items={c.top ?? []} hrefOf={filterHref} />
              <TierListBoard title="Trending this week" items={c.trending ?? []} hrefOf={filterHref} />
            </div>
            <Tabs selectedKey={tab} onSelectionChange={(k) => setTab(k as "class" | "purpose")}>
              <TabList type="button-border" items={[{ id: "class", label: "By class" }, { id: "purpose", label: "By purpose" }]}>{(t) => <Tab {...t} />}</TabList>
            </Tabs>
            <div className="flex flex-col gap-4">
              {tab === "class"
                ? CLASS_NAMES.map((k) => <TierListBoard key={k} title={k} items={c[`class:${k}`] ?? []} hrefOf={filterHref} />)
                : Object.entries(PURPOSES).map(([k, l]) => <TierListBoard key={k} title={l} items={c[`purpose:${k}`] ?? []} hrefOf={filterHref} />)}
            </div>
            {data.updatedAt && <p className="text-xs text-tertiary">Last updated {new Date(data.updatedAt * 1000).toLocaleString()}.</p>}
          </>
        )}
      </div>
    </SiteShell>
  );
}
