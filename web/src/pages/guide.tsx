/**
 * /guide: install a loot filter, pick a strictness, show hidden loot, keep it updated, FAQ.
 * The answers live in cloud/src/shared/guide.ts so search engines get the same FAQ (cloud/src/seo.ts).
 */
import { useState } from "react";
import { STRICTNESS_NAMES } from "@shared/lists";
import { FAQ, neighbours, suggestStrictness, type Stage } from "@shared/guide";
import { Button } from "@/components/base/buttons/button";
import { NativeSelect } from "@/components/base/select/select-native";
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

const STEPS: { title: string; text: React.ReactNode }[] = [
  {
    title: "1. Get a filter",
    text: <>Pick one on <a className="underline" href="/filters">Filters</a> (there's one for every class, stage and strictness) or make your own in the <a className="underline" href="/editor">editor</a>. Every filter has a loot preview, so you can see it before you download.</>,
  },
  {
    title: "2. Put it in your game folder",
    text: <>Download the <b>.filter</b> file and move it to <code className="rounded bg-secondary px-1">Documents\My Games\Path of Exile 2</code>. In Chrome or Edge, the editor's <b>Save to game folder</b> does this for you, and the desktop app does it on its own.</>,
  },
  {
    title: "3. Pick it in the game",
    text: <>In Path of Exile 2 open <b>Options</b>, then <b>Game</b>, then <b>Item Filter</b>. Choose the filter from the list and press the reload button next to it. Changes to the file show up after another reload, without restarting.</>,
  },
];

export default function Guide() {
  const [stage, setStage] = useState<Stage>("early-maps");
  const [wealth, setWealth] = useState("2");
  const pick = suggestStrictness(stage, Number(wealth));
  const near = neighbours(pick);
  return (
    <SiteShell active="/guide">
      <PageHeader
        kicker="Two minutes, start to finish"
        title="How to install a loot filter"
        lead="Get a filter, drop it in your game folder, pick it in the game. Then choose the right strictness and keep it current. Everything here is free."
        actions={<Button size="lg" href="/filters">Find a filter</Button>}
      />
      <Section title="Install it on PC" lead="Three steps. The desktop app does steps 2 and 3 for you and keeps the filter updated.">
        <div className="grid gap-4 lg:grid-cols-3">
          {STEPS.map((s) => (
            <Panel key={s.title} title={s.title}><p className="text-md text-secondary">{s.text}</p></Panel>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <Button size="lg" color="secondary" href="/desktop">Get the desktop app</Button>
          <Button size="lg" color="secondary" href="/console">Playing on PlayStation or Xbox?</Button>
        </div>
      </Section>
      <Section id="strictness" title="Which strictness should I pick?" lead="Stricter filters hide more of the cheap stuff. Tell me where you are and I'll pick one to start with.">
        <Panel tone="brand">
          <div className="grid gap-4 md:grid-cols-2">
            <NativeSelect label="Where are you?" value={stage} onChange={(e) => setStage(e.target.value as Stage)} options={STAGES} />
            <NativeSelect label="Roughly how much are your items worth?" value={wealth} onChange={(e) => setWealth(e.target.value)} options={WEALTH} disabled={stage === "campaign"} />
          </div>
          <p className="mt-4 text-md text-secondary" aria-live="polite">
            Start with <b className="text-primary">{STRICTNESS_NAMES[pick]}</b>.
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
            { href: "/prices", title: "Watch prices move", text: "Currency values change through a league. Our filters re-sort currency by today's the price source prices every day." },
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
