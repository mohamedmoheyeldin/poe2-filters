/** /about: who runs this (one developer), free forever, open to contributors, not affiliated with GGG. Public. */
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { Button } from "@/components/base/buttons/button";
import { SOLO_TEXT, SOLO_TITLE, SYNC_TEXT, SYNC_TITLE } from "@/lib/copy";

const CREDITS = [
  { name: "NeverSink's PoE2 filters", what: "NeverSink's own filters, listed here unchanged, and the item tiers (which items show, and how good they are) under the site's own filters", license: "MIT", href: "https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2" },
  { name: "the price source", what: "the trade prices our filters sort currency, omens, essences, fragments, runes and soul cores by", license: "public API", href: "" },
  { name: "Untitled UI React", what: "interface components and icons", license: "MIT", href: "https://github.com/untitleduico/react" },
  { name: "React", what: "website framework", license: "MIT", href: "https://react.dev" },
  { name: "React Aria", what: "accessible interface building blocks", license: "Apache-2.0", href: "https://react-spectrum.adobe.com/react-aria/" },
  { name: "Tailwind CSS", what: "styling", license: "MIT", href: "https://tailwindcss.com" },
  { name: "Vite", what: "website build tool", license: "MIT", href: "https://vite.dev" },
  { name: "Tauri", what: "the desktop app", license: "MIT or Apache-2.0", href: "https://tauri.app" },
  { name: "Inter, Cinzel and Alegreya SC", what: "fonts", license: "SIL Open Font License", href: "https://fonts.google.com" },
  { name: "Cloudflare", what: "hosting for the website and filters", license: "service", href: "https://www.cloudflare.com" },
];

const FAQ: [string, string][] = [
  ["Is it really free?", "Yes. Every filter and every feature, for every player. There are no ads, no paid tiers and no locked features, and I don't collect money from players."],
  ["Where do the filters come from?", "Three places. NeverSink's own PoE2 filters, listed unchanged and credited to him. The site's own filters, drawn with poe2filters.com's original looks (colours, label sizes, beams, map icons, sounds and file layout), on top of NeverSink's item tiers. And filters players make in the editor and share, which credit the filter they were forked from."],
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
      />
      <Section title="Built by one player, for everyone" lead="Not a company, not a business: free, and open to anyone who wants to help.">
        <p className="max-w-3xl text-md text-secondary">
          I'm a Path of Exile 2 player, and I built PoE2 Filters because great loot filters should be easy to get, easy to
          understand and always current, on every device. It isn't a company and it isn't a business. It's free, it will stay
          free, and it's open to anyone who wants to help.
        </p>
        <div className="flex flex-wrap gap-3">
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
          {FAQ.map(([q, a]) => (
            <details key={q} className="group rounded-xl border border-secondary bg-secondary px-5 py-4">
              <summary className="cursor-pointer font-display text-lg text-primary outline-focus-ring focus-visible:outline-2">{q}</summary>
              <p className="mt-2 text-md text-secondary">{a}</p>
            </details>
          ))}
        </div>
      </Section>
      <Section id="credits" last title="Credits" lead="PoE2 Filters stands on the work of others. Thank you to everyone behind these projects.">
        <ul className="flex flex-col divide-y divide-secondary rounded-xl border border-secondary bg-secondary">
          {CREDITS.map((c) => (
            <li key={c.name} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3">
              <span className="text-md text-primary"><a className="font-semibold underline-offset-2 hover:underline" href={c.href}>{c.name}</a> <span className="text-secondary">{c.what}</span></span>
              <span className="text-sm text-tertiary">{c.license}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-tertiary">
          Path of Exile is a trademark of Grinding Gear Games. PoE2 Filters isn't affiliated with or endorsed by Grinding Gear Games, and
          uses no game art, logos or official fonts.
        </p>
      </Section>
    </SiteShell>
  );
}
