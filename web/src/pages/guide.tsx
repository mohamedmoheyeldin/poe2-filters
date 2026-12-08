/**
 * /guide: install a loot filter, pick a strictness, show hidden loot, keep it updated, FAQ.
 * The answers live in cloud/src/shared/guide.ts so search engines get the same FAQ (cloud/src/seo.ts).
 */
import { useState } from "react";
import { STRICTNESS, STRICTNESS_NAMES } from "@shared/lists";
import { FAQ, neighbors, suggestStrictness, type Stage } from "@shared/guide";
import { Button } from "@/components/base/buttons/button";
import { NativeSelect } from "@/components/base/select/select-native";
import { Tab, TabList, TabPanel, Tabs } from "@/components/application/tabs/tabs";
import { Disclosure, LinkCards, PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";

const STAGES: { value: Stage; label: string }[] = [
  { value: "campaign", label: "Campaign (acts and interludes)" },
  { value: "early-maps", label: "Early maps (waystone tier 1 to 10)" },
  { value: "endgame", label: "Endgame (tier 11 and up)" },
];

const WEALTH = [
  { value: "0", label: "Less than 1 Divine Orb" },
  { value: "2", label: "1 to 5 Divine Orbs" },
  { value: "20", label: "5 to 100 Divine Orbs" },
  { value: "150", label: "More than 100 Divine Orbs" },
];

type Platform = "pc" | "mac" | "linux" | "console";
/** A path or command: may wrap after a slash or backslash, never in the middle of a word. */
const code = (t: string) => (
  <code className="rounded bg-secondary px-1">
    {t.split(/(?<=\S[\\/])/).map((part, i) => <span key={i}>{i > 0 && <wbr />}{part}</span>)}
  </code>
);
const b = (t: string) => <b className="text-primary">{t}</b>;
const PICK_IN_GAME = <>In Path of Exile 2 open {b("Options")}, then {b("Game")}, then {b("Item Filter")}. Choose the filter and press the reload button next to the list. Or type {code("/itemfilter")} and the file name (without .filter) in chat.</>;

const PLATFORMS: { id: Platform; label: string; title: string; lead: string; steps: { title: string; text: React.ReactNode }[]; help?: React.ReactNode; actions: { href: string; label: string }[] }[] = [
  {
    id: "pc",
    label: "Windows PC",
    title: "Install it on a Windows PC",
    lead: "Three steps. The desktop app does steps 2 and 3 for you and keeps the filter updated.",
    steps: [
      { title: "1. Get a filter", text: <>Pick one on <a className="underline" href="/filters">Filters</a> (there's one for every class, stage and strictness) or make your own in the <a className="underline" href="/editor">editor</a>. Every filter has a loot preview, so you can see it before you download.</> },
      { title: "2. Put it in your game folder", text: <>Download the {b(".filter")} file and move it to {code("Documents\\My Games\\Path of Exile 2")}. In Chrome or Edge, {b("Save to game folder")} on a filter page or in the editor does this in one click.</> },
      { title: "3. Pick it in the game", text: PICK_IN_GAME },
    ],
    actions: [{ href: "/desktop", label: "Get the desktop app for Windows" }],
  },
  {
    id: "mac",
    label: "Mac",
    title: "Install it on a Mac",
    lead: "The desktop app does this for you and keeps the filter updated. Or copy the file in yourself: it takes a minute.",
    steps: [
      { title: "1. Get a filter", text: <>Pick one on <a className="underline" href="/filters">Filters</a> or make your own in the <a className="underline" href="/editor">editor</a>, and press {b("Download")}. The file lands in your Downloads folder.</> },
      { title: "2. Find the game's filter folder", text: <>It's usually {code("~/Documents/My Games/Path of Exile 2")} or {code("~/Library/Application Support/Path of Exile 2")}. In Finder press {b("Cmd+Shift+G")} and paste one of them.</> },
      { title: "3. Move it in and pick it", text: <>Drag the {b(".filter")} file into that folder. {PICK_IN_GAME}</> },
    ],
    help: <>Playing through CrossOver or another Windows layer? The folder is inside the bottle, under {code("drive_c/users/<you>/Documents/My Games/Path of Exile 2")}. Still not sure? Open Terminal and run {code("find ~ -name poe2_production_Config.ini 2>/dev/null")}: the filter goes in the folder it prints. In Chrome or Edge you can also use {b("Save to game folder")}; press {b("Cmd+Shift+.")} in the folder picker to see the hidden Library folder.</>,
    actions: [{ href: "/desktop", label: "Get the desktop app for Mac" }, { href: "/console", label: "Playing through GeForce Now? Use the console way" }],
  },
  {
    id: "linux",
    label: "Linux and Steam Deck",
    title: "Install it on Linux or Steam Deck",
    lead: "The desktop app runs on Linux and finds the game's folder inside Steam's Proton prefix for you. Or copy the file in by hand.",
    steps: [
      { title: "1. Get a filter", text: <>Pick one on <a className="underline" href="/filters">Filters</a> or make your own in the <a className="underline" href="/editor">editor</a>, and press {b("Download")}. On Steam Deck, switch to {b("Desktop Mode")} first.</> },
      { title: "2. Put it in the Proton folder", text: <>With Steam, the game's folder is {code("~/.local/share/Steam/steamapps/compatdata/2694490/pfx/drive_c/users/steamuser/Documents/My Games/Path of Exile 2")}.</> },
      { title: "3. Pick it in the game", text: PICK_IN_GAME },
    ],
    help: <>Game in another Steam library? Start from that library's {code("steamapps")} folder instead. Flatpak Steam keeps it under {code("~/.var/app/com.valvesoftware.Steam/.local/share/Steam")}. Still not sure? Run {code("find ~ -name poe2_production_Config.ini 2>/dev/null")} in a terminal: the filter goes in the folder it prints.</>,
    actions: [{ href: "/desktop", label: "Get the desktop app for Linux" }],
  },
  {
    id: "console",
    label: "PlayStation and Xbox",
    title: "Use it on PlayStation or Xbox",
    lead: "Consoles can't load files, so the filter goes on your pathofexile.com account and the game picks it up from there. You need a computer or phone for a few minutes.",
    steps: [
      { title: "1. Copy the filter", text: <>Open your filter in the <a className="underline" href="/editor">editor</a> (or press {b("Customize it")} on any filter), then {b("Export")} › {b("For Xbox or PlayStation")} › {b("Copy the filter text")}.</> },
      { title: "2. Paste it on pathofexile.com", text: <>Sign in at <a className="underline" href="https://www.pathofexile.com">pathofexile.com</a> with the account linked to your console (link it once under {b("Manage Account")} › {b("Secondary Login")}). Open your profile's {b("Item Filters")} tab, create a filter for Path of Exile 2, paste and save.</> },
      { title: "3. Pick it in the game", text: <>On the console open {b("Options")} › {b("Game")} › {b("Item Filter")} and choose the filter by the name you gave it. To update it later, paste the new text over the old one on pathofexile.com.</> },
    ],
    actions: [{ href: "/console", label: "Step-by-step console guide with pictures" }],
  },
];

const guess = (): Platform => {
  const h = location.hash.replace("#", "");
  if (PLATFORMS.some((p) => p.id === h)) return h as Platform;
  const ua = navigator.userAgent;
  if (/PlayStation|Xbox/i.test(ua)) return "console";
  if (/Macintosh|Mac OS X/.test(ua)) return "mac";
  if (/Linux|X11/.test(ua) && !/Android/.test(ua)) return "linux";
  return "pc";
};

export default function Guide() {
  const [platform, setPlatform] = useState<Platform>(guess);
  const plat = PLATFORMS.find((p) => p.id === platform)!;
  const [stage, setStage] = useState<Stage>("early-maps");
  const [wealth, setWealth] = useState("2");
  const suggested = suggestStrictness(stage, Number(wealth));
  const [override, setOverride] = useState<string>("");
  const pick = (override || suggested) as typeof suggested;
  const near = neighbors(pick);
  return (
    <SiteShell active="/guide">
      <PageHeader
        kicker="Two minutes, start to finish"
        title="How to install a loot filter"
        lead="Step-by-step for Windows, Mac, Linux, Steam Deck, PlayStation and Xbox. Then choose the right strictness and keep your filter current. Everything here is free."
        actions={<Button size="lg" href="/filters">Find a filter</Button>}
      />
      <Section id="install" title="Install it" lead="Pick what you play on. Every way is free.">
        <Tabs className="items-center gap-4" selectedKey={platform} onSelectionChange={(k) => { setPlatform(k as Platform); history.replaceState(null, "", `#${k}`); }}>
          <TabList type="button-border" className="max-w-full flex-wrap justify-center" items={PLATFORMS.map((p) => ({ id: p.id, label: p.label }))}>{(t) => <Tab {...t} />}</TabList>
          <TabPanel id={platform} className="flex w-full flex-col gap-4">
        <div className="flex flex-col items-center gap-2 text-center">
          <h3 className="text-xl">{plat.title}</h3>
          <p className="max-w-3xl text-md text-tertiary">{plat.lead}</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {plat.steps.map((st) => (
            <Panel key={st.title} title={st.title}><p className="text-md text-secondary">{st.text}</p></Panel>
          ))}
        </div>
        {plat.help && <Disclosure title="Can't find the folder?"><p>{plat.help}</p></Disclosure>}
        <div className="flex flex-wrap justify-center gap-3">
          {plat.actions.map((x) => <Button key={x.href + x.label} size="lg" color="secondary" href={x.href}>{x.label}</Button>)}
        </div>
          </TabPanel>
        </Tabs>
      </Section>
      <Section id="strictness" title="Which strictness should I pick?" lead="Stricter filters hide more of the cheap stuff. Tell me where you are and how rich you are and I'll suggest one, or pick any of the seven yourself.">
        <Panel tone="brand">
          <div className="grid gap-4 md:grid-cols-3">
            <NativeSelect label="Where are you?" value={stage} onChange={(e) => setStage(e.target.value as Stage)} options={STAGES} />
            <NativeSelect label="Roughly how much are your items worth?" value={wealth} onChange={(e) => setWealth(e.target.value)} options={WEALTH} />
            <NativeSelect label="Strictness" value={override} onChange={(e) => setOverride(e.target.value)} options={[{ label: `Recommended: ${STRICTNESS_NAMES[suggested]}`, value: "" }, ...STRICTNESS.map((x) => ({ label: STRICTNESS_NAMES[x], value: x }))]} />
          </div>
          <p className="mt-4 text-md text-secondary" aria-live="polite">
            {override && override !== suggested ? <>You picked <b className="text-primary">{STRICTNESS_NAMES[pick]}</b> (we'd suggest {STRICTNESS_NAMES[suggested]} for this).</> : <>Start with <b className="text-primary">{STRICTNESS_NAMES[pick]}</b>.</>}
            {near.stricter && <> If the screen feels busy, try {STRICTNESS_NAMES[near.stricter]}.</>}
            {near.looser && <> If you're short of currency, try {STRICTNESS_NAMES[near.looser]}.</>}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button size="md" href={`/filters?strictness=${pick}`}>Filters at {STRICTNESS_NAMES[pick]}</Button>
            <Button size="md" color="secondary" href="/editor">Make my own</Button>
          </div>
        </Panel>
      </Section>
      <Section title="Good habits" lead="What experienced players do with their filters.">
        <LinkCards
          columns={2}
          items={[
            { href: "#hidden", title: "Hold Alt to see hidden loot", text: "Hidden items are still on the ground. Hold Alt (L3 on a controller) to show them while you hold it." },
            { href: "/editor#presets", title: "Go stricter as you get richer", text: "Start the campaign on Regular, then move up a strictness or two in maps. One click in the editor, and your own changes stay." },
            { href: "/desktop", title: "Keep it up to date", text: "Update after patches and as you get richer. The desktop app does it in the background for free." },
            { href: "/editor", title: "Turn sounds down for cheap drops", text: "Keep loud sounds for drops that matter, so you notice them. The editor changes any sound in one click." },
          ]}
        />
      </Section>
      <Section id="hidden" last title="Questions" lead="What players ask most about loot filters.">
        <div className="flex flex-col gap-3">
          {FAQ.map(([q, a]) => (
            <Disclosure key={q} title={q}><p>{a}{/console guide/.test(a) && <> <a className="underline" href="/console">Open the console guide</a>.</>}</p></Disclosure>
          ))}
        </div>
      </Section>
    </SiteShell>
  );
}
