/** / : the new home page. Stacked full-width sections, one primary action, honest wording. */
import { useEffect, useState } from "react";
import { Download01, Eye, LayersThree01, RefreshCw01, Share07, Star01, Tool02 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { TierListBoard, type FilterCardData } from "@/components/poe2/community";
import { LootPreview, type PreviewItem } from "@/components/poe2/loot-preview";
import { SiteShell } from "@/components/site-shell";
import { api, filterHref } from "@/lib/api";
import { SOLO_TEXT, SOLO_TITLE, SYNC_TEXT, SYNC_TITLE } from "@/lib/copy";

const DEMO: PreviewItem[] = [
  { key: "1", text: "Mirror of Kalandra", look: { size: 45, text: [255, 0, 0, 255], border: [255, 0, 0, 255], bg: [255, 255, 255, 255], sound: { id: "6", vol: 300 }, effect: { color: "Red", temp: false }, icon: { size: 0, color: "Red", shape: "Star" } } },
  { key: "2", text: "Divine Orb", look: { size: 45, text: [255, 0, 0, 255], border: [255, 0, 0, 255], bg: [255, 255, 255, 255], sound: { id: "6", vol: 300 }, effect: { color: "Red", temp: false }, icon: { size: 0, color: "Red", shape: "Star" } } },
  { key: "3", text: "Chaos Orb", look: { size: 45, text: [255, 255, 255, 255], border: [255, 255, 255, 255], bg: [245, 105, 90, 255], sound: { id: "1", vol: 300 }, effect: { color: "Red", temp: false }, icon: { size: 0, color: "Red", shape: "Circle" } } },
  { key: "4", text: "Exalted Orb", look: { size: 42, text: [0, 0, 0, 255], border: [0, 0, 0, 255], bg: [245, 139, 87, 255], sound: { id: "2", vol: 300 }, effect: { color: "White", temp: false }, icon: { size: 1, color: "Yellow", shape: "Circle" } } },
  { key: "5", text: "Heavy Belt", look: { size: 45, text: [255, 255, 255, 255], border: [255, 255, 255, 255], bg: [188, 96, 37, 255], effect: { color: "Brown", temp: false }, icon: { size: 0, color: "Brown", shape: "Star" } } },
  { key: "6", text: "Ruby Ring", look: { size: 36, text: [255, 255, 119, 255], border: [255, 255, 119, 200], bg: [0, 0, 0, 220] } },
  { key: "7", text: "Scroll of Wisdom", look: { size: 32 } },
];

const FEATURES = [
  { icon: Eye, title: "See it before you play", text: "Every filter is previewed on in-game style scenes: labels, beams, map icons and sounds. Paste an item from the game and see exactly which rule shows it." },
  { icon: Tool02, title: "Customize every rule", text: "Start from a game stage, move items between tiers, restyle labels, add your own rules. Simple for new players, deep for experts." },
  { icon: RefreshCw01, title: "Always up to date, free", text: "Your changes sit on top of NeverSink's filter. Every new release, they're applied again automatically. No subscription, no Patreon." },
  { icon: Share07, title: "Shared by the community", text: "Publish your filter, rate others and follow the ones you like. Every filter says in plain words what it changes." },
  { icon: LayersThree01, title: "Desktop app", text: "Installs your filters into the game folder and keeps them current in the background, on Windows and Linux." },
  { icon: Star01, title: "Top lists", text: "The best filters by class, ascendancy and purpose, ranked by what players download and rate." },
];

interface DownloadInfo {
  version: string;
  files: Record<string, { name: string; size: number }>;
}

export default function Home() {
  const [charts, setCharts] = useState<Record<string, FilterCardData[]> | null>(null);
  const [dl, setDl] = useState<DownloadInfo | null>(null);
  useEffect(() => {
    api<{ charts: Record<string, FilterCardData[]> }>("/api/charts").then((c) => setCharts(c.charts)).catch(() => setCharts({}));
    api<DownloadInfo>("/download/info").then(setDl).catch(() => setDl(null));
  }, []);
  const isLinux = typeof navigator !== "undefined" && /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent);

  return (
    <SiteShell active="/">
      <section className="flex w-full flex-col items-center gap-6 border-b border-secondary bg-[radial-gradient(ellipse_at_top,rgba(181,139,70,.14),transparent_60%)] px-4 py-14 text-center md:px-8">
        <h1 className="font-display text-display-md text-primary md:text-display-lg">Path of Exile 2 loot filters, done right</h1>
        <p className="max-w-3xl text-lg text-secondary">
          Get a great filter in under a minute, see exactly how it looks in game, customize every rule, and keep it up to date
          automatically. Free for everyone, always.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button size="xl" href="/editor">Get your filter</Button>
          <Button size="xl" color="secondary" href="/filters">Browse community filters</Button>
        </div>
        <p className="text-sm text-tertiary">Built on NeverSink's filters. No ads, no paid tiers, no account needed to start.</p>
      </section>

      <section className="flex w-full flex-col gap-4 border-b border-secondary px-4 py-12 md:px-8">
        <h2 className="font-display text-display-xs text-primary">This is how your loot will look</h2>
        <p className="text-md text-tertiary">Click a label to hear its alert (approximate sound). Switch the scene to check labels stay readable everywhere.</p>
        <LootPreview items={DEMO} />
      </section>

      <section className="flex w-full flex-col gap-6 border-b border-secondary px-4 py-12 md:px-8">
        <h2 className="font-display text-display-xs text-primary">Everything in one place</h2>
        <div className="flex flex-col gap-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="flex w-full items-start gap-4 rounded-xl border border-secondary bg-secondary p-5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-tertiary text-fg-brand-primary"><f.icon className="size-5" aria-hidden /></span>
              <div>
                <h3 className="text-lg font-semibold text-primary">{f.title}</h3>
                <p className="mt-1 text-md text-secondary">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="flex w-full flex-col gap-4 border-b border-secondary px-4 py-12 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-display-xs text-primary">Top community filters</h2>
          <Button color="link-color" href="/charts">All top lists</Button>
        </div>
        {charts === null ? <div className="h-48 animate-pulse rounded-xl bg-secondary" /> : <TierListBoard title="Top 10 this week" items={charts.top ?? []} hrefOf={filterHref} />}
      </section>

      <section id="download" className="flex w-full flex-col gap-4 border-b border-secondary px-4 py-12 md:px-8">
        <h2 className="font-display text-display-xs text-primary">The desktop app</h2>
        <p className="max-w-3xl text-md text-secondary">
          Installs your filters straight into the game's filter folder and keeps them updated in the background. It checks for its own
          updates too, and never touches filters you edited yourself without asking.
        </p>
        <div className="flex flex-wrap gap-3">
          {dl ? (
            <>
              <Button size="lg" iconLeading={Download01} href={isLinux ? "/download/linux-appimage" : "/download/windows"}>
                Download for {isLinux ? "Linux" : "Windows"} · v{dl.version}
              </Button>
              <Button size="lg" color="secondary" href={isLinux ? "/download/windows" : "/download/linux-appimage"}>{isLinux ? "Windows" : "Linux (AppImage)"}</Button>
              {dl.files["linux-deb"] && <Button size="lg" color="secondary" href="/download/linux-deb">Linux (.deb)</Button>}
            </>
          ) : (
            <p className="text-sm text-tertiary">Downloads are loading. If they don't appear, try again in a minute.</p>
          )}
        </div>
      </section>

      <section className="flex w-full flex-col gap-4 px-4 py-12 md:px-8">
        <div className="flex w-full flex-col gap-2 rounded-xl border border-secondary bg-secondary p-6">
          <h2 className="text-lg font-semibold text-primary">{SOLO_TITLE}</h2>
          <p className="text-md text-secondary">{SOLO_TEXT}</p>
        </div>
        <div className="flex w-full flex-col gap-2 rounded-xl border border-brand bg-secondary p-6">
          <h2 className="text-lg font-semibold text-primary">{SYNC_TITLE}</h2>
          <p className="text-md text-secondary">{SYNC_TEXT}</p>
          <div><Button color="link-color" href="/about">About this project</Button></div>
        </div>
      </section>
    </SiteShell>
  );
}
