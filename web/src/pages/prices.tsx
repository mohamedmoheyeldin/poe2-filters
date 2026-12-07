/**
 * /prices: today's PoE2 exchange prices (the price source, fetched hourly by the Worker), sorted into the
 * value tiers our filters use, with 14 days of history and what changed tier since yesterday.
 */
import { useEffect, useMemo, useState } from "react";
import { SearchLg } from "@untitledui/icons";
import { MIN_VOLUME, STALE_AFTER, THRESHOLDS, updatedAgo, type PriceSheet } from "@filter/prices";
import { Input } from "@/components/base/input/input";
import { NativeSelect } from "@/components/base/select/select-native";
import { Button } from "@/components/base/buttons/button";
import { EmptyPanel, ErrorPanel, Skeleton } from "@/components/poe2/states";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { api } from "@/lib/api";

interface History { league: string; days: { day: string; items: Record<string, number> }[] }

const TIER_NAMES: Record<string, string> = { s: "S", a: "A", b: "B", c: "C", d: "D", e: "E" };
const TIER_LEADS: Record<string, string> = {
  s: "Half a Divine Orb or more. Loud and big in every filter.",
  a: "A tenth of a Divine or more.",
  b: "Worth picking up in maps.",
  c: "Small change.",
  d: "Shown in looser filters only.",
  e: "Barely worth the click.",
};
const letterFor = (div: number) => THRESHOLDS.find(([, min]) => div >= min)![0];

/** "0.42 div" or "3.1 ex" when an Exalted Orb price is known and the value is small. */
function money(div: number, exDiv: number | null): string {
  if (div >= 1) return `${div >= 100 ? Math.round(div) : div.toFixed(div >= 10 ? 1 : 2)} div`;
  if (exDiv && exDiv > 0) {
    const ex = div / exDiv;
    return `${ex >= 10 ? Math.round(ex) : ex >= 1 ? ex.toFixed(1) : ex.toFixed(2)} ex`;
  }
  return `${div.toFixed(3)} div`;
}

function Trend({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="text-xs text-quaternary">new</span>;
  const w = 72, h = 20;
  const lo = Math.min(...values), hi = Math.max(...values);
  const y = (v: number) => (hi === lo ? h / 2 : h - 2 - ((v - lo) / (hi - lo)) * (h - 4));
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${y(v).toFixed(1)}`).join(" ");
  const up = values[values.length - 1] >= values[0];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${up ? "Up" : "Down"} over ${values.length} days`} className={up ? "text-success-primary" : "text-error-primary"}>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function Change({ now, then }: { now: number; then: number | undefined }) {
  if (!then) return <span className="text-quaternary">–</span>;
  const pct = ((now - then) / then) * 100;
  if (Math.abs(pct) < 0.5) return <span className="text-tertiary">0%</span>;
  return <span className={pct > 0 ? "text-success-primary" : "text-error-primary"}>{pct > 0 ? "+" : ""}{pct >= 100 ? Math.round(pct) : pct.toFixed(1)}%</span>;
}

export default function Prices() {
  const [sheet, setSheet] = useState<PriceSheet | null>(null);
  const [hist, setHist] = useState<History | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  useEffect(() => {
    api<PriceSheet>("/api/prices").then(setSheet).catch((e: Error) => setErr(e.message));
    api<History>("/api/prices/history").then(setHist).catch(() => setHist(null));
  }, []);

  const rows = useMemo(() => {
    if (!sheet) return [];
    const days = hist && hist.league === sheet.league ? hist.days : [];
    // Yesterday: the last history day before today's (UTC).
    const today = new Date(sheet.at * 1000).toISOString().slice(0, 10);
    const prev = [...days].reverse().find((d) => d.day < today);
    return Object.entries(sheet.items)
      .map(([name, p]) => ({
        name,
        ...p,
        tier: letterFor(p.div),
        prev: prev?.items[name],
        trend: [...days.filter((d) => d.day < today).map((d) => d.items[name]).filter((v): v is number => v > 0), p.div],
      }))
      .sort((a, b) => b.div - a.div);
  }, [sheet, hist]);

  const cats = useMemo(() => [...new Set(rows.map((r) => r.cat).filter(Boolean))].sort() as string[], [rows]);
  const exDiv = sheet?.items["Exalted Orb"]?.div ?? null;
  const shown = rows.filter((r) => (!cat || r.cat === cat) && (!q || r.name.toLowerCase().includes(q.toLowerCase())));
  const moved = rows.filter((r) => r.prev && r.vol >= MIN_VOLUME && letterFor(r.prev) !== r.tier);
  const updated = sheet ? new Date(sheet.at * 1000) : null;

  return (
    <SiteShell active="/prices">
      <PageHeader
        kicker="Updated every hour"
        title="PoE2 prices today"
        lead="What currency, runes, essences, omens, fragments, gems and uniques trade for right now, in Divine Orbs and Exalted Orbs. Our filters sort these items into tiers by the same prices, every day."
        actions={<Button size="lg" color="secondary" href="">Prices from the price source</Button>}
      >
        {sheet && updated && (
          <p className="text-sm text-tertiary">{sheet.league} league · {updatedAgo(sheet.at, Date.now() / 1000)} ({updated.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}) · {rows.length} items</p>
        )}
        {sheet && Date.now() / 1000 - sheet.at > STALE_AFTER && (
          <p className="text-sm text-warning-primary">the price source hasn't answered for a while, so these prices may be out of date. Our filters stop using prices older than a day and a half.</p>
        )}
      </PageHeader>
      {err && (
        <Section label="Error">
          <ErrorPanel title="Prices aren't loaded yet">They're fetched from the price source every hour. Try again in a little while.</ErrorPanel>
        </Section>
      )}
      {!sheet && !err && (
        <Section label="Loading">
          <Skeleton className="h-96" label="Loading today's prices" />
        </Section>
      )}
      {sheet && !rows.length && (
        <Section label="New league">
          <EmptyPanel title={`${sheet.league} has just started`}>Prices show here once enough has traded, usually within a few hours. Until then our filters use NeverSink's own currency tiers.</EmptyPanel>
        </Section>
      )}
      {sheet && rows.length > 0 && (
        <>
          <Section title="Changed tier since yesterday" lead="These items now show differently in our filters, because their price crossed a tier line.">
            {moved.length ? (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {moved.map((r) => {
                  const up = r.div > (r.prev ?? 0);
                  return (
                    <Panel key={r.name}>
                      <p className="text-md font-semibold text-primary">{r.name}</p>
                      <p className="text-sm text-secondary">
                        {TIER_NAMES[letterFor(r.prev!)]} → <b className={up ? "text-success-primary" : "text-error-primary"}>{TIER_NAMES[r.tier]}</b> · {money(r.div, exDiv)} (<Change now={r.div} then={r.prev} />)
                      </p>
                    </Panel>
                  );
                })}
              </div>
            ) : (
              <EmptyPanel title={hist ? "Nothing crossed a tier line today" : "History starts today"}>
                {hist ? "Prices moved, but every item stayed in its tier." : "Come back tomorrow to see what moved."}
              </EmptyPanel>
            )}
          </Section>
          <Section last title="Every price" lead="Sorted from most to least valuable, grouped by the tier our filters give them. Thinly traded items are marked: filters keep NeverSink's tier for those.">
            <div className="grid gap-3 md:grid-cols-[1fr_16rem]">
              <Input icon={SearchLg} aria-label="Search items" placeholder="Search items" value={q} onChange={setQ} />
              <NativeSelect aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)} options={[{ label: "All categories", value: "" }, ...cats.map((c) => ({ label: c.replace(/([a-z])([A-Z])/g, "$1 $2"), value: c }))]} />
            </div>
            {THRESHOLDS.map(([tier]) => {
              const list = shown.filter((r) => r.tier === tier);
              if (!list.length) return null;
              return (
                <Panel key={tier} title={`${TIER_NAMES[tier]} tier · ${list.length}`}>
                  <p className="mb-3 text-sm text-tertiary">{TIER_LEADS[tier]}</p>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[32rem] table-fixed text-left text-sm">
                      <colgroup><col /><col className="w-32" /><col className="w-40" /><col className="w-28" /></colgroup>
                      <thead className="text-xs uppercase tracking-wide text-tertiary">
                        <tr><th className="py-2 pr-4 font-semibold">Item</th><th className="py-2 pr-4 font-semibold">Price</th><th className="py-2 pr-4 font-semibold">Since yesterday</th><th className="py-2 font-semibold">{hist ? `${Math.min(14, (hist.days.length || 1))} days` : "Trend"}</th></tr>
                      </thead>
                      <tbody>
                        {list.map((r) => (
                          <tr key={r.name} className="border-t border-secondary">
                            <td className="py-2 pr-4 text-md text-primary">
                              {r.name}
                              {(r.low || (!r.n && r.vol < MIN_VOLUME)) && <span className="ml-2 text-xs text-quaternary">{r.n !== undefined ? "few listed" : "thinly traded"}</span>}
                              {r.held && <span className="ml-2 text-xs text-quaternary">last good price</span>}
                            </td>
                            <td className="py-2 pr-4 whitespace-nowrap text-md text-secondary">{money(r.div, exDiv)}</td>
                            <td className="py-2 pr-4 whitespace-nowrap"><Change now={r.div} then={r.prev} /></td>
                            <td className="py-2"><Trend values={r.trend} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Panel>
              );
            })}
            {!shown.length && <EmptyPanel title="No item matches">Try another name or category.</EmptyPanel>}
            <p className="text-sm text-tertiary">Prices by <a className="underline" href="">the price source</a>, from the in-game currency exchange. Values are averages and can differ from what you'll get in a trade.</p>
          </Section>
        </>
      )}
    </SiteShell>
  );
}
