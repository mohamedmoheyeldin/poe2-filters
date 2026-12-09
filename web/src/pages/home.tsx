/**
 * / : the home page, told as a story (like another site's anniversary page): a short hero, the
 * live preview, then how PoE2 Filters came to be, chapter by chapter, ending at today. Then top
 * filters, the desktop app and the one-developer note. Wording in the owner's voice ("I").
 */
import { useEffect, useState } from "react";
import { Download01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { TierListBoard, type FilterCardData } from "@/components/poe2/community";
import { type PreviewItem } from "@/components/poe2/loot-preview";
import { FilterPreview, PreviewChoice, StageChoice, stageArea, useDrop } from "@/components/poe2/preview-panel";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { Skeleton } from "@/components/poe2/states";
import { Story, type Chapter } from "@/components/poe2/story";
import { api, filterHref } from "@/lib/api";
import { SOLO_TEXT, SOLO_TITLE } from "@/lib/copy";
import { STRICTNESS, STRICTNESS_NAMES } from "@shared/lists";
import { DEFAULT_TEMPLATE, FAMILIES, NEVERSINK_LOOK, TEMPLATES } from "@filter/template";
import { LaunchBanner } from "@/components/poe2/launch-banner";
import { appDownloadHref, countAppDownload } from "@/lib/downloads";
import { getDownloadInfo, publicFetch, type DownloadInfo } from "@/lib/site-info";


type RGB = [number, number, number, number];
const L = (size: number, text: RGB | null, border: RGB | null, bg: RGB | null, extra: Partial<PreviewItem["look"]> = {}): PreviewItem["look"] =>
  ({ size, ...(text ? { text } : {}), ...(border ? { border } : {}), ...(bg ? { bg } : {}), ...extra });
const RED: RGB = [255, 0, 0, 255], WHITE: RGB = [255, 255, 255, 255], BLACK: RGB = [0, 0, 0, 255];
const S_TIER = L(45, RED, RED, WHITE, { sound: { id: "6", vol: 300 }, effect: { color: "Red", temp: false }, icon: { size: 0, color: "Red", shape: "Star" } });
const A_TIER = L(45, WHITE, WHITE, [240, 90, 35, 255], { sound: { id: "1", vol: 300 }, effect: { color: "Red", temp: false }, icon: { size: 0, color: "Red", shape: "Circle" } });
const B_TIER = L(42, BLACK, BLACK, [249, 150, 25, 255], { sound: { id: "2", vol: 250 }, effect: { color: "Yellow", temp: false }, icon: { size: 1, color: "Yellow", shape: "Circle" } });
const C_TIER = L(38, [255, 207, 132, 255], [255, 207, 132, 255], [30, 22, 10, 240], { effect: { color: "Yellow", temp: true }, icon: { size: 2, color: "Yellow", shape: "Circle" } });
const UNIQUE_TOP = L(45, WHITE, WHITE, [175, 96, 37, 255], { sound: { id: "3", vol: 300 }, effect: { color: "Brown", temp: false }, icon: { size: 0, color: "Brown", shape: "Star" } });
const UNIQUE = L(38, [175, 96, 37, 255], [175, 96, 37, 255], [20, 10, 4, 235], { effect: { color: "Brown", temp: true }, icon: { size: 2, color: "Brown", shape: "Pentagon" } });
const RARE_GOOD = L(38, [255, 255, 119, 255], [255, 255, 119, 255], [10, 10, 10, 235], { icon: { size: 2, color: "Yellow", shape: "Diamond" } });
const WAYSTONE = L(40, BLACK, BLACK, [235, 235, 235, 255], { sound: { id: "4", vol: 250 }, effect: { color: "White", temp: false }, icon: { size: 1, color: "White", shape: "Square" } });
const GEM = L(38, [27, 162, 155, 255], [27, 162, 155, 255], [8, 20, 20, 235], { effect: { color: "Cyan", temp: true }, icon: { size: 2, color: "Cyan", shape: "Triangle" } });
const HIDE = { hide: true } as PreviewItem["look"];

/** Shown when the live NeverSink filter can't be loaded: a typical map's drops, styled like it. */
const DEMO: PreviewItem[] = ([
  ["Mirror of Kalandra", S_TIER, "Currency"], ["Divine Orb", S_TIER, "Currency"], ["Exalted Orb", A_TIER, "Currency"], ["Orb of Annulment", A_TIER, "Currency"],
  ["Chaos Orb", B_TIER, "Currency"], ["Vaal Orb", B_TIER, "Currency"], ["Regal Orb", C_TIER, "Currency"], ["Orb of Alchemy", C_TIER, "Currency"],
  ["Orb of Augmentation", L(36, null, [190, 178, 135, 255], null), "Currency"], ["Orb of Transmutation", L(36, null, [190, 178, 135, 255], null), "Currency"],
  ["Scroll of Wisdom", L(30, null, null, null), "Currency"], ["2,450 Gold", L(32, [220, 190, 110, 255], null, null), "Currency"], ["Gold", L(26, [200, 175, 105, 255], null, null), "Currency"],
  ["Heavy Belt", UNIQUE_TOP, "Unique"], ["Leather Belt", UNIQUE, "Unique"], ["Waystone (Tier 15)", WAYSTONE, "Normal"], ["Waystone (Tier 12)", L(38, BLACK, BLACK, [200, 200, 200, 255], { icon: { size: 2, color: "White", shape: "Square" } }), "Normal"],
  ["Uncut Skill Gem", GEM, "Gem"], ["Uncut Support Gem", L(34, null, [27, 162, 155, 255], null), "Gem"],
  ["Sapphire Ring", RARE_GOOD, "Rare"], ["Gold Amulet", RARE_GOOD, "Rare"], ["Prismatic Ring", L(34, null, null, null), "Rare"], ["Utility Belt", L(32, null, null, null), "Rare"],
  ["Ruby Ring", L(32, null, null, null), "Magic"], ["Ultimate Life Flask", L(32, null, null, null), "Magic"], ["Ultimate Mana Flask", L(30, null, null, null), "Normal"],
  ["Iron Ring", HIDE, "Normal"], ["Crude Bow", HIDE, "Normal"], ["Wooden Club", HIDE, "Magic"], ["Leather Vest", HIDE, "Normal"],
] as [string, PreviewItem["look"], PreviewItem["rarity"]][]).map(([text, look, rarity], i) => ({
  key: `d${i}`, text, look, rarity,
  info: { subtitle: rarity === "Currency" ? "Currency" : `${rarity} item`, rule: look.hide ? "Hidden by the filter" : "Example look, like NeverSink's filter" },
}));


/** How PoE2 Filters came to be. Only things that really happened, in order. */
const CHAPTERS: Chapter[] = [
  {
    id: "ch-updater", kicker: "Chapter one", title: "It started with an updater",
    text: <p>I play Path of Exile 2, and like most players I use NeverSink's filter. Every time it changed, I downloaded it again and copied it into the game folder by hand. So I built a small app to do that for me: pick a style and a strictness once, and it keeps the filter in your game folder up to date in the background.</p>,
    image: { src: "/img/app.webp", alt: "The first PoE2 Filters desktop app: filter styles and strictness levels" },
    action: { label: "Get the desktop app", href: "/desktop" },
  },
  {
    id: "ch-mine", kicker: "Chapter two", title: "Your changes come first",
    text: <p>The first thing I wanted after that was to keep my own tweaks. The app learned to leave filters you edited alone unless you ask, to tell you what changed in each new release, and to update itself.</p>,
  },
  {
    id: "ch-web", kicker: "Chapter three", title: "A home on the web",
    text: <p>Then came poe2filters.com, so you could pick a filter without installing anything. From day one it's been free for everyone, and the code is open (MIT license). No ads, no paid tiers, no Patreon.</p>,
  },
  {
    id: "ch-ggg", kicker: "Chapter four", title: "Waiting on Grinding Gear Games",
    text: <p>I'd love your filters to land straight on your Path of Exile account, on PC and console. I built it and tried it with a practice account, and asked GGG for access to their official API. Until they say yes, that part stays switched off: I'd rather wait than work around their rules.</p>,
    image: { src: "/img/dashboard.webp", alt: "Account sync tried out with a practice account (switched off until GGG approves it)" },
  },
  {
    id: "ch-editor", kicker: "Chapter five", title: "An editor for every rule",
    text: <p>Downloading a filter is a start, but every build wants something different. So I built the editor: presets by game stage and class, tier lists you rearrange, the look of every label, and your own rules. Your filter gets one of this site's own looks, and whatever you change sits on top of NeverSink's item tiers, so every new release is applied for you again.</p>,
    action: { label: "Open the editor", href: "/editor" },
  },
  {
    id: "ch-preview", kicker: "Chapter six", title: "See your loot before you play",
    text: <p>A filter is only as good as what it shows you. The preview above drops a map's worth of loot next to your character: labels, beams, map icons and sounds. Hover any label to see which rule shows it, or hold Alt to see what's hidden.</p>,
    action: { label: "Back to the preview", href: "#preview" },
  },
  {
    id: "ch-share", kicker: "Chapter seven", title: "Sharing, without accounts",
    text: <p>Good filters deserve to be shared. Publish yours with just a name and an avatar: no email, no password. Anyone can rate and download it, and every filter says in plain words what it changes. Every filter made here carries your name as co-author.</p>,
    action: { label: "Browse community filters", href: "/filters" },
  },
];

export default function Home() {
  const [charts, setCharts] = useState<Record<string, FilterCardData[]> | null>(null);
  // undefined while loading, null when the download server can't be reached.
  const [dl, setDl] = useState<DownloadInfo | null | undefined>(undefined);
  useEffect(() => {
    api<{ charts: Record<string, FilterCardData[]> }>("/api/charts").then((c) => setCharts(c.charts)).catch(() => setCharts({}));
    void getDownloadInfo().then(setDl);
  }, []);
  // The real thing when it's available: a strict filter run on a sample of drops, drawn with one of
  // the site's own looks (or NeverSink's). Switches: strictness, look, and the game stage.
  const [level, setLevel] = useState(3);
  const [style, setStyle] = useState<string>(DEFAULT_TEMPLATE);
  const [stage, setStage] = useState("endgame");
  const [live, setLive] = useState<boolean | null>(null);
  const [loot, setLoot] = useState<PreviewItem[]>(DEMO);
  const drop = useDrop();
  const [built, setBuilt] = useState<{ text: string; toItems: typeof import("@/lib/preview").previewFromText } | null>(null);
  useEffect(() => {
    let gone = false;
    publicFetch(`/api/editor/base?level=${level}&style=NORMAL`)
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then(async (base) => {
        const [{ previewFromText }, { applyRecipe }] = await Promise.all([import("@/lib/preview"), import("@filter/recipe")]);
        const text = applyRecipe(base, { v: 1, base: { level, style: "NORMAL" }, look: { id: style } }).text;
        if (!gone) setBuilt({ text, toItems: previewFromText });
      })
      .catch(() => { if (!gone) setLive(false); });
    return () => { gone = true; };
  }, [level, style]);
  // The drop (every tier, or a random one) is rolled again without rebuilding the filter.
  useEffect(() => {
    if (!built) return;
    const items = built.toItems(built.text, stageArea(stage), drop.drop);
    if (items.length > 8) { setLoot(items); setLive(true); }
  }, [built, stage, drop.drop]);
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const isLinux = /Linux/.test(ua) && !/Android/.test(ua);
  const isMac = /Macintosh|Mac OS X/.test(ua) && !/iPhone|iPad/.test(ua);
  // The visitor's own system first, then the others (same choice as the /desktop page).
  const systems = [
    { kind: "windows", label: "Windows" },
    { kind: "mac", label: "Mac" },
    { kind: "linux-appimage", label: "Linux (AppImage)" },
    { kind: "linux-deb", label: "Linux (.deb)" },
  ];
  const mainKind = isLinux ? "linux-appimage" : isMac ? "mac" : "windows";
  const mainLabel = isLinux ? "Linux" : isMac ? "Mac" : "Windows";

  return (
    <SiteShell active="/">
      <PageHeader
        kicker="From one PoE2 player to another"
        title="Loot filters, made with you"
        lead="What started as a small app to keep filters up to date grew into a place to make, preview and share your own. This is how it happened, and where it is today."
        actions={<div className="flex flex-wrap gap-3">
          <Button size="lg" href="/editor">Get your filter</Button>
          <Button size="lg" color="secondary" href="#story">Start at the beginning</Button>
        </div>}
      >
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-tertiary" aria-label="In short">
          <li>Free, always</li><li aria-hidden>·</li><li>Open source</li><li aria-hidden>·</li><li>No account needed</li><li aria-hidden>·</li><li>Original filter looks</li>
        </ul>
        <LaunchBanner />
      </PageHeader>

      <Section id="preview" title="This is how your loot will look"
        lead="Loot from one area, through a real filter in one of the site's own looks (or NeverSink's, to compare). Hover a label to see which rule shows it, click to hear its alert, hold Alt to see what the filter hides.">
        <FilterPreview items={loot} drop={live !== false ? drop : undefined} controls={live !== false && <>
          <PreviewChoice label="Strictness" value={level} options={STRICTNESS.map((k, i) => [i, STRICTNESS_NAMES[k]] as [number, string])} onChange={setLevel} />
          <label className="flex items-center gap-1.5 text-sm text-tertiary">
            <span className="mr-1">Look</span>
            <select value={style} onChange={(e) => setStyle(e.target.value)}
              className="rounded-md border border-secondary bg-primary px-2.5 py-1 text-sm text-primary outline-focus-ring focus-visible:outline-2">
              {FAMILIES.map((f) => (
                <optgroup key={f.id} label={`poe2filters.com: ${f.name}`}>
                  {TEMPLATES.filter((t) => t.family === f.id).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </optgroup>
              ))}
              <optgroup label="NeverSink's filter"><option value={NEVERSINK_LOOK}>NeverSink's look</option></optgroup>
            </select>
          </label>
          <StageChoice value={stage} onChange={setStage} />
        </>} />
      </Section>

      <Section id="story" title="The story so far" lead="Built by one player, one piece at a time.">
        <Story
          chapters={CHAPTERS}
          ending={
            <>
              <p className="story-kicker">And that leads to today</p>
              <p className="max-w-2xl text-md text-secondary">Next on my list: filters made from your build, community filters in the desktop app, and account sync once Grinding Gear Games approves it. Until then, make it yours.</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Button size="lg" href="/editor">Make your filter</Button>
                <Button size="lg" color="secondary" href="/filters">Find one</Button>
              </div>
            </>
          }
        />
      </Section>

      <Section title="Top community filters" lead="The filters players downloaded and rated most this week."
        actions={<Button color="link-color" href="/charts">All top lists</Button>}>
        {charts === null ? <Skeleton className="h-48" label="Loading the top filters" /> : <TierListBoard title="Top 10 this week" items={charts.top ?? []} hrefOf={filterHref} />}
      </Section>

      <Section id="download" title="The desktop app"
        lead="Installs your filters straight into the game's filter folder and keeps them updated in the background. It checks for its own updates too, and never touches filters you edited yourself without asking.">
        <div className="flex flex-wrap justify-center gap-3">
          {dl ? (
            <>
              <Button size="lg" iconLeading={Download01} href={appDownloadHref(dl, mainKind)} onPress={() => countAppDownload(dl, mainKind)}>
                Download for {mainLabel}
              </Button>
              {systems.filter((x) => x.kind !== mainKind && dl.files[x.kind]).map((x) => (
                <Button key={x.kind} size="lg" color="secondary" href={appDownloadHref(dl, x.kind)} onPress={() => countAppDownload(dl, x.kind)}>{x.label}</Button>
              ))}
            </>
          ) : dl === undefined ? (
            <Skeleton className="h-12 w-72 rounded-lg" label="Loading downloads" />
          ) : (
            <Button size="lg" color="secondary" iconLeading={Download01} href="https://github.com/mohamedmoheyeldin/poe2-filters/releases/latest">Get it from GitHub</Button>
          )}
        </div>
      </Section>

      <Section last>
        <Panel title={SOLO_TITLE}>
          <p className="text-md text-secondary">{SOLO_TEXT}</p>
          <div><Button color="link-color" href="/about">About this project</Button></div>
        </Panel>
      </Section>
    </SiteShell>
  );
}
