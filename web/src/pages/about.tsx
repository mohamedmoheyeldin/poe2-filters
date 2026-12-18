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

/** The smaller credits as one line of links: "React · Vite · Tauri". The license shows on hover. */
const linkLine = (list: Credit[]) => list.map((c, i) => (
  <span key={c.name}>{i > 0 && " · "}<a className="underline decoration-[var(--p2-line-strong)] underline-offset-4 hover:text-primary" href={c.href} rel="noopener" title={`${c.what.charAt(0).toUpperCase() + c.what.slice(1)} (${c.license})`}>{c.name}</a></span>
));

const FAQ: [string, string][] = [
  ["Is it really free?", "Yes. Every filter and every feature, for every player. There are no ads, no paid tiers and no locked features, and I don't collect money from players."],
  ["Where do the filters come from?", "I make every one of them here, from the ground up: their own item tiers and rules, and poe2filters.com's original looks (colors, label sizes, beams, map icons, sounds and file layout). I'll do my best to keep all of them up to date, and I keep adding new ones. You can still make any of them your own in the editor."],
  ["Will my custom filter stay up to date?", "Yes. Your changes are saved as a layer on top of the base filter. When the item tiers under it are updated, your changes are applied to them again automatically. If one of them no longer fits, you'll see exactly which one."],
  ["Can I sync filters to my Path of Exile account?", "Not yet. It's coming once the core features are finished and Grinding Gear Games approves the app for their official API. Until then, download filters here or keep them updated with the desktop app."],
  ["Can I help?", "Yes, please. The code is open on GitHub. Ideas, bug reports and contributions are all welcome, and they help a one-person project more than you might think."],
];

export default function About() {
  return (
    <SiteShell active="/about">
      <PageHeader
        kicker="One player, one project"
        title="About PoE2 Filters"
        lead="PoE2 Filters is a free home for Path of Exile 2 loot filters. Browse, preview, customize and keep your filters up to date, on this website and in the desktop app."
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
          <Button size="lg" color="secondary" href="https://github.com/mohamedmoheyeldin/poe2filters.com">Contribute on GitHub</Button>
        </div>
        <Panel title={SOLO_TITLE}>
          <p className="text-md text-secondary">{SOLO_TEXT}</p>
        </Panel>
        <Panel title={SYNC_TITLE} tone="brand">
          <p className="text-md text-secondary">{SYNC_TEXT}</p>
        </Panel>
      </Section>
      <Section title="My promise to players" lead="Kept current after every change to the game, and better with your help.">
        <Panel title="Every filter kept up to date, and new ones added" tone="brand">
          <p className="text-md text-secondary">
            poe2filters.com will do its best to keep every filter, and everything else here, up to date. I'll keep adding
            new filters too, so the one collection you find here is all you need.
          </p>
        </Panel>
        <Panel title="Fixed and updated soon after every game change">
          <p className="text-md text-secondary">
            Whenever Path of Exile 2 changes, from a patch or a hotfix to a new league or new items, I do my best to fix,
            update and improve everything here as soon as I can: the filters, the editor, the preview and the desktop app.
            If something looks wrong after a patch, let me know and it goes straight to the top of my list.
          </p>
        </Panel>
        <Panel title="Community help is always welcome">
          <p className="text-md text-secondary">
            I'm always happy when players pitch in. Report a bug, ask a question, suggest an idea, show off your filter, or
            send code on GitHub. Every bit of help makes PoE2 Filters better for everyone who plays.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Button color="secondary" href="/contact">Send feedback</Button>
            <Button color="secondary" href="https://github.com/mohamedmoheyeldin/poe2filters.com/issues">Report a bug on GitHub</Button>
            <Button color="secondary" href="https://github.com/mohamedmoheyeldin/poe2filters.com/discussions">Ask or share on GitHub Discussions</Button>
          </div>
        </Panel>
        <Panel title="About me">
          <p className="text-md text-secondary">
            I'm Mohamed Moheyeldin, a Forward Deployed Engineer building software with the people who use it. I've spent
            more than 11 years in software and quality engineering, and I build PoE2 Filters the same way I build everything
            else: listen to the people using it first, show the work early, test every change before it ships, and let your
            feedback decide what comes next.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Button color="secondary" href="https://mohamedmoheyeldin.com/">Visit mohamedmoheyeldin.com</Button>
          </div>
        </Panel>
      </Section>
      <Section title="Questions" lead="The things players ask me most.">
        <div className="flex flex-col gap-3">
          {FAQ.map(([q, a]) => <Disclosure key={q} title={q}><p>{a}</p></Disclosure>)}
        </div>
      </Section>
      <Section id="credits" last title="Credits" lead="PoE2 Filters stands on the work of others. Thank you.">
        <LinkCards columns={2} items={CREDITS.filter((c) => c.main).map(card)} />
        <Panel title="Built with">
          <p className="text-md text-secondary">{linkLine(CREDITS.filter((c) => !c.main))}</p>
          <p className="text-sm text-tertiary">Open-source software under the MIT, Apache-2.0 and SIL Open Font licenses, hosted on Cloudflare. PoE2 Filters itself: the code is Apache 2.0, the filters are CC BY 4.0 (credit "poe2filters.com by Mohamed Moheyeldin"), and the Adaptive Filtering engine and its data are all rights reserved. <a className="underline hover:text-secondary" href="/licensing">Licensing in full</a>.</p>
        </Panel>
        <Panel title="Color themes">
          <p className="text-md text-secondary">{linkLine(PALETTE_CREDITS)}</p>
          <p className="text-sm text-tertiary">A few looks take their colors from these open-source color themes. A filter drawn with one of them names it, with its license, in the file's credits.</p>
        </Panel>
      </Section>
    </SiteShell>
  );
}
