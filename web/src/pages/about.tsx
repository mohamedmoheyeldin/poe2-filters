/** /about: who runs this (one developer), free forever, open to contributors, not affiliated with GGG. Public. */
import { Disclosure, LinkCards, PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { Button } from "@/components/base/buttons/button";
import { CREDITS, PALETTE_CREDITS, type Credit } from "@shared/credits";
import { SITE_VERSION } from "@shared/version";
import { SOLO_TEXT, SOLO_TITLE, SYNC_TEXT, SYNC_TITLE } from "@/lib/copy";

/** A credit as a link card: "MIT license", "Public API" and so on. */
const card = (c: Credit) => ({
  href: c.href,
  title: c.name,
  text: c.what.charAt(0).toUpperCase() + c.what.slice(1) + ".",
  tag: /licen[cs]e|©|scheme|service|API/i.test(c.license) ? c.license.charAt(0).toUpperCase() + c.license.slice(1) : `${c.license} license`,
});

const FAQ: [string, string][] = [
  ["Is it really free?", "Yes. Every filter and every feature, for every player. There are no ads, no paid tiers and no locked features, and I don't collect money from players."],
  ["Does poe2filters.com change NeverSink's filters?", "No. NeverSink's filters are his work, offered here exactly as he releases them. All this site does is make them easier for any PoE2 player to find, preview, install and keep up to date. Questions about his filters or tiers belong on NeverSink's GitHub repository."],
  ["Where do the filters come from?", "Three places. NeverSink's own PoE2 filters, unchanged and credited to him. The site's own filters, drawn with poe2filters.com's original looks (colors, label sizes, beams, map icons, sounds and file layout), on top of NeverSink's item tiers. And filters players make in the editor and share, which credit the filter they were forked from."],
  ["Will my custom filter stay up to date?", "Yes. Your changes are saved as a layer on top of the base filter. When NeverSink releases new item tiers, your changes are applied to them again automatically. If one of them no longer fits, you'll see exactly which one."],
  ["Can I sync filters to my Path of Exile account?", "Not yet. It's coming once the core features are finished and Grinding Gear Games approves the app for their official API. Until then, download filters here or keep them updated with the desktop app."],
  ["Can I help?", "Yes, please. The code is open on GitHub. Ideas, bug reports and contributions are all welcome, and they help a one-person project more than you might think."],
];

export default function About() {
  return (
    <SiteShell active="/about">
      <PageHeader
        kicker="One player, one project"
        title="About PoE2 Filters"
        lead="PoE2 Filters is a free home for Path of Exile 2 loot filters. Browse, preview, customize, share and keep your filters up to date, on this website and in the desktop app."
      >
        <span className="p2-version text-xs" title="The website and the desktop app are both in beta">{SITE_VERSION}</span>
      </PageHeader>
      <Section title="Built by one player, for everyone" lead="Not a company, not a business: free, and open to anyone who wants to help.">
        <p className="mx-auto max-w-3xl text-center text-md text-secondary">
          I'm a Path of Exile 2 player, and I built PoE2 Filters because great loot filters should be easy to get, easy to
          understand and always current, on every device. It isn't a company and it isn't a business. It's free, it will stay
          free, and it's open to anyone who wants to help.
        </p>
        <p className="mx-auto max-w-3xl text-center text-md text-secondary">
          Want to say hi in game? My Path of Exile account is{" "}
          <a
            className="font-medium text-brand-secondary underline hover:text-primary"
            href="https://www.pathofexile.com/account/view-profile/GamzoTop-9492"
            rel="noopener"
          >
            GamzoTop#9492
          </a>
          .
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button size="lg" href="/filters">Browse filters</Button>
          <Button size="lg" color="secondary" href="https://github.com/mohamedmoheyeldin/poe2-filters">Contribute on GitHub</Button>
        </div>
        <Panel title={SOLO_TITLE}>
          <p className="text-md text-secondary">{SOLO_TEXT}</p>
        </Panel>
        <Panel title={SYNC_TITLE} tone="brand">
          <p className="text-md text-secondary">{SYNC_TEXT}</p>
        </Panel>
      </Section>
      <Section title="Questions" lead="The things players ask me most.">
        <div className="flex flex-col gap-3">
          {FAQ.map(([q, a]) => <Disclosure key={q} title={q}><p>{a}</p></Disclosure>)}
        </div>
      </Section>
      <Section id="credits" last title="Credits" lead="PoE2 Filters stands on the work of others. Thank you to everyone behind these projects.">
        <LinkCards items={CREDITS.map(card)} />
        <h3 className="text-center text-lg font-semibold text-primary">Color themes</h3>
        <p className="mx-auto max-w-3xl text-center text-md text-tertiary">
          Some of our looks take their colors from these open-source color themes. Each filter built with one of them also names it, with its license, in the file's credits.
        </p>
        <LinkCards items={PALETTE_CREDITS.map(card)} />
      </Section>
    </SiteShell>
  );
}
