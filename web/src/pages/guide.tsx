/**
 * /guide: install a loot filter, pick a strictness, show hidden loot, keep it updated, FAQ.
 * The answers live in cloud/src/shared/guide.ts so search engines get the same FAQ (cloud/src/seo.ts).
 */
import { useState } from "react";
import { STRICTNESS, STRICTNESS_NAMES } from "@shared/lists";
import { faqFor, neighbors, suggestStrictness, type Stage } from "@shared/guide";
import { href, lang, t } from "@/i18n";
import { GUIDE } from "@/i18n/guide";
import { rich } from "@/i18n/rich";
import { Button } from "@/components/base/buttons/button";
import { NativeSelect } from "@/components/base/select/select-native";
import { Tab, TabList, TabPanel, Tabs } from "@/components/application/tabs/tabs";
import { Disclosure, LinkCards, PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";

const T = t(GUIDE);
const STAGES: { value: Stage; label: string }[] = (["campaign", "early-maps", "endgame"] as Stage[]).map((value, i) => ({ value, label: T.stages[i] }));
const WEALTH = ["0", "2", "20", "150"].map((value, i) => ({ value, label: T.wealth[i] }));

type Platform = "pc" | "mac" | "linux" | "console";
const ACTION_LINKS: Record<Platform, string[]> = { pc: [href("/desktop")], mac: [href("/desktop"), "/console"], linux: [href("/desktop")], console: ["/console"] };
/** Each platform's steps, with "{pick}" standing for how to pick the filter in game. */
const PLATFORMS = (["pc", "mac", "linux", "console"] as Platform[]).map((id) => {
  const p = T.platforms[id];
  return {
    id, label: p.label, title: p.title, lead: p.lead,
    steps: p.steps.map(([title, text]) => ({ title, text: rich(text.replace("{pick}", T.pickInGame)) })),
    help: p.help ? rich(p.help) : undefined,
    actions: p.actions.map((label, i) => ({ href: ACTION_LINKS[id][i], label })),
  };
});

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
        kicker={T.kicker}
        title={T.title}
        lead={T.lead}
        actions={<Button size="lg" href="/filters">{T.findFilter}</Button>}
      />
      <Section id="install" title={T.installTitle} lead={T.installLead}>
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
        {plat.help && <Disclosure title={T.cantFind}><p>{plat.help}</p></Disclosure>}
        <div className="flex flex-wrap justify-center gap-3">
          {plat.actions.map((x) => <Button key={x.href + x.label} size="lg" color="secondary" href={x.href}>{x.label}</Button>)}
        </div>
          </TabPanel>
        </Tabs>
      </Section>
      <Section id="strictness" title={T.strictTitle} lead={T.strictLead}>
        <Panel tone="brand">
          <div className="grid gap-4 md:grid-cols-3">
            <NativeSelect label={T.where} value={stage} onChange={(e) => setStage(e.target.value as Stage)} options={STAGES} />
            <NativeSelect label={T.worth} value={wealth} onChange={(e) => setWealth(e.target.value)} options={WEALTH} />
            <NativeSelect label={T.strictness} value={override} onChange={(e) => setOverride(e.target.value)} options={[{ label: T.recommended(STRICTNESS_NAMES[suggested]), value: "" }, ...STRICTNESS.map((x) => ({ label: STRICTNESS_NAMES[x], value: x }))]} />
          </div>
          <p className="mt-4 text-md text-secondary" aria-live="polite">
            {rich(override && override !== suggested ? T.picked(STRICTNESS_NAMES[pick], STRICTNESS_NAMES[suggested]) : T.startWith(STRICTNESS_NAMES[pick]))}
            {near.stricter && T.busy(STRICTNESS_NAMES[near.stricter])}
            {near.looser && T.short(STRICTNESS_NAMES[near.looser])}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button size="md" href={`/filters?strictness=${pick}`}>{T.filtersAt(STRICTNESS_NAMES[pick])}</Button>
            <Button size="md" color="secondary" href="/editor">{T.makeOwn}</Button>
          </div>
        </Panel>
      </Section>
      <Section title={T.habitsTitle} lead={T.habitsLead}>
        <LinkCards
          columns={2}
          items={T.habits.map(([title, text], i) => ({ href: ["#hidden", "/editor#presets", href("/desktop"), "/editor"][i], title, text }))}
        />
      </Section>
      <Section id="hidden" last title={T.qTitle} lead={T.qLead}>
        <div className="flex flex-col gap-3">
          {faqFor(lang).map(([q, a], i) => (
            <Disclosure key={q} title={q}><p>{a}{i === 3 && <> <a className="underline" href="/console">{T.openConsole}</a>.</>}</p></Disclosure>
          ))}
        </div>
      </Section>
    </SiteShell>
  );
}
