/**
 * / : the home page, told as a story (like another site's anniversary page): a short hero, the
 * live preview, then how PoE2 Filters came to be, chapter by chapter, ending at today. Then
 * the desktop app and the one-developer note. Wording in the owner's voice ("I").
 */
import { filterCounts, roundedDown } from "@filter/counts";
import { useEffect, useState } from "react";
import { Download01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { type PreviewItem } from "@/components/poe2/loot-preview";
import { FilterPreview, PreviewChoice, StageChoice, stageArea, useDrop } from "@/components/poe2/preview-panel";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { Skeleton } from "@/components/poe2/states";
import { Story, type Chapter } from "@/components/poe2/story";
import { href, t } from "@/i18n";
import { HOME } from "@/i18n/home";
import { UI } from "@/i18n/ui";
import { STRICTNESS, STRICTNESS_HINTS, STRICTNESS_LABELS, STRICTNESS_NAMES } from "@shared/lists";
import { DEFAULT_TEMPLATE, FAMILIES, TEMPLATES } from "@filter/template";
import { AdaptiveSection } from "@/components/poe2/adaptive";
import { ADAPTIVE } from "@/i18n/adaptive";
import { AUTO_LEVELS } from "@filter/mains";
import type { Lang } from "@/i18n";

/** Under the preview while Strictness is Adaptive: which strictness is showing, and why. */
const SYNC_NOTE: Record<Lang, (level: string) => string> = {
  en: (l) => `Adaptive Filtering: ${l} here. Change the stage and the strictness follows, as it does in the game with the desktop app.`,
  pt: (l) => `Adaptive Filtering: ${l} aqui. Mude o estágio e o rigor acompanha, como no jogo com o app para PC.`,
  es: (l) => `Adaptive Filtering: ${l} aquí. Cambia la etapa y el rigor la sigue, como en el juego con la app de escritorio.`,
  de: (l) => `Adaptive Filtering: hier ${l}. Ändere die Phase, und die Strenge folgt, wie im Spiel mit der Desktop-App.`,
  ru: (l) => `Adaptive Filtering: здесь ${l}. Смените этап, и строгость изменится, как в игре с приложением.`,
  ko: (l) => `Adaptive Filtering: 여기서는 ${l}. 단계를 바꾸면 데스크톱 앱을 쓸 때처럼 엄격도가 따라 바뀝니다.`,
};
/** The link under the hero to the newest changelog entry. */
const LATEST_UPDATE: Record<Lang, string> = {
  en: "Latest update", pt: "Última atualização", es: "Última actualización", de: "Letztes Update", ru: "Последнее обновление", ko: "최근 업데이트",
};
import { CHANGELOG } from "@shared/changelog-data";
import { LaunchBanner } from "@/components/poe2/launch-banner";
import { appDownloadHref, countAppDownload } from "@/lib/downloads";
import { getDownloadInfo, publicFetch, type DownloadInfo } from "@/lib/site-info";


const T = t(HOME);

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

/** Shown when the live filter can't be loaded: a typical map's drops, styled like it. */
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
  info: { subtitle: rarity === "Currency" ? T.currency : T.item(rarity ?? "Normal"), rule: look.hide ? T.demoHidden : T.demoRule },
}));


/** How PoE2 Filters came to be. Only things that really happened, in order. */
const CHAPTER_IDS = ["ch-updater", "ch-mine", "ch-web", "ch-ggg", "ch-editor", "ch-preview", "ch-collection"];
const CHAPTER_MEDIA: Record<string, { image?: string; small?: string; width?: number; height?: number; href?: string }> = {
  "ch-updater": { image: "/img/app/app-top.webp", small: "/img/app/app-top-800.webp", width: 1600, height: 1152, href: href("/desktop") },
  "ch-ggg": { image: "/img/dashboard.webp", small: "/img/dashboard-800.webp", width: 1400, height: 1000 },
  "ch-editor": { href: "/editor" },
  "ch-preview": { href: "#preview" },
  "ch-collection": { href: "/filters" },
};
const CHAPTERS: Chapter[] = CHAPTER_IDS.map((id, i) => {
  const c = T.chapters[i], m = CHAPTER_MEDIA[id] ?? {};
  return {
    id, kicker: c.kicker, title: c.title, text: <p>{c.text}</p>,
    ...(m.image ? { image: { src: m.image, alt: c.alt ?? "", width: m.width, height: m.height, small: m.small } } : {}),
    ...(m.href && c.action ? { action: { label: c.action, href: m.href } } : {}),
  };
});

const COUNTS = filterCounts();

export default function Home() {
  // undefined while loading, null when the download server can't be reached.
  const [dl, setDl] = useState<DownloadInfo | null | undefined>(undefined);
  useEffect(() => {
    void getDownloadInfo().then(setDl);
  }, []);
  // The real thing when it's available: a strict filter run on a sample of drops, drawn with one of
  // the site's own looks (or the base's). Switches: strictness, look, and the game stage.
  // -1 is Adaptive: the strictness follows the stage, as the desktop app would load it.
  const [pick, setPick] = useState(-1);
  const [style, setStyle] = useState<string>(DEFAULT_TEMPLATE);
  const [stage, setStage] = useState("endgame");
  const level = pick < 0 ? (stage === "campaign" ? AUTO_LEVELS.campaign : AUTO_LEVELS.maps) : pick;
  const [live, setLive] = useState<boolean | null>(null);
  const [loot, setLoot] = useState<PreviewItem[]>(DEMO);
  const drop = useDrop();
  const [built, setBuilt] = useState<{ text: string; toItems: typeof import("@/lib/preview").previewFromText } | null>(null);
  useEffect(() => {
    let gone = false;
    publicFetch(`/api/editor/base?level=${level}&style=NORMAL`)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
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
        kicker={T.kicker}
        title={T.title}
        lead={T.lead(COUNTS.looks, roundedDown(COUNTS.filters).replace("+", ""))}
        actions={<div className="flex flex-wrap gap-3">
          <Button size="lg" color="secondary" href="/editor">{T.getFilter}</Button>
          <Button size="lg" href={href("/adaptive")}>Adaptive Filtering</Button>
          <Button size="lg" color="secondary" href="#story">{T.startBeginning}</Button>
        </div>}
      >
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-tertiary" aria-label={T.inShort}>
          <li>{T.short[0]}</li><li aria-hidden>·</li><li>{T.short[1]}</li><li aria-hidden>·</li><li>{T.short[2]}</li><li aria-hidden>·</li><li>{T.short[3]}</li>
        </ul>
        <p className="max-w-2xl text-md text-secondary">{T.promise}</p>
        {CHANGELOG[0] && <p className="text-sm text-tertiary">{t(LATEST_UPDATE)}: <a className="underline hover:text-secondary" href={`/changelog#${CHANGELOG[0].id}`}>{CHANGELOG[0].name}</a></p>}
        <LaunchBanner />
      </PageHeader>

      <AdaptiveSection />

      <Section id="preview" title={T.previewTitle} lead={T.previewLead}>
        <FilterPreview items={loot} drop={live !== false ? drop : undefined} controls={live !== false && <>
          <PreviewChoice label={t(UI.preview.strictness)} value={pick} options={[[-1, "Adaptive (Auto)"], ...STRICTNESS.map((k, i) => [i, STRICTNESS_LABELS[k], STRICTNESS_HINTS[k]] as [number, string, string])]} onChange={setPick} />
          <p className="w-full text-center text-xs text-tertiary">{t(UI.preview.strictnessOrder)}</p>
          {pick < 0 && <p className="w-full text-center text-sm text-tertiary">{t(SYNC_NOTE)(STRICTNESS_NAMES[STRICTNESS[level]])} <a className="underline hover:text-secondary" href={href("/adaptive")}>{t(ADAPTIVE).more}</a></p>}
          <label className="flex items-center gap-1.5 text-sm text-tertiary">
            <span className="mr-1 select-none">{t(UI.preview.look)}</span>
            <select value={style} onChange={(e) => setStyle(e.target.value)}
              className="rounded-md border border-secondary bg-primary px-2.5 py-1 text-sm text-primary outline-focus-ring focus-visible:outline-2">
              {FAMILIES.map((f) => (
                <optgroup key={f.id} label={`poe2filters.com: ${f.name}`}>
                  {TEMPLATES.filter((t) => t.family === f.id).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <StageChoice value={stage} onChange={setStage} />
        </>} />
      </Section>


      <Section id="story" title={T.storyTitle} lead={T.storyLead}>
        <Story
          chapters={CHAPTERS}
          ending={
            <>
              <p className="story-kicker">{T.endKicker}</p>
              <p className="max-w-2xl text-md text-secondary">{T.endText}</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Button size="lg" href="/editor">{T.makeFilter}</Button>
                <Button size="lg" color="secondary" href="/filters">{T.findOne}</Button>
              </div>
            </>
          }
        />
      </Section>

      <Section id="download" title={T.appTitle} lead={T.appLead}>
        <div className="flex flex-wrap justify-center gap-3">
          {dl ? (
            <>
              <Button size="lg" iconLeading={Download01} href={appDownloadHref(dl, mainKind)} onPress={() => countAppDownload(dl, mainKind)}>
                {T.downloadFor(mainLabel)}
              </Button>
              {systems.filter((x) => x.kind !== mainKind && dl.files[x.kind]).map((x) => (
                <Button key={x.kind} size="lg" color="secondary" href={appDownloadHref(dl, x.kind)} onPress={() => countAppDownload(dl, x.kind)}>{x.label}</Button>
              ))}
            </>
          ) : dl === undefined ? (
            <Skeleton className="h-12 w-72 rounded-lg" label={T.loadingDownloads} />
          ) : (
            <Button size="lg" color="secondary" iconLeading={Download01} href="https://github.com/mohamedmoheyeldin/poe2-filters/releases/latest">{T.fromGitHub}</Button>
          )}
        </div>
      </Section>

      <Section last>
        <Panel title={t(UI.solo.title)}>
          <p className="text-md text-secondary">{t(UI.solo.text)}</p>
          <div><Button color="link-color" href="/about">{t(UI.solo.about)}</Button></div>
        </Panel>
      </Section>
    </SiteShell>
  );
}
