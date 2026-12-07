/** /about: who runs this, free forever, open to contributors, not affiliated with GGG. Public. */
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/base/buttons/button";

const FAQ: [string, string][] = [
  ["Is it really free?", "Yes. Every filter, every feature, for everyone. No ads, no paid tiers, no Patreon-locked features. The project doesn't collect money from players."],
  ["Where do the filters come from?", "Pre-made filters come only from sources the site owner approved, today NeverSink's PoE2 filters. Community filters are built on top of them and always credit NeverSink and the filter they were forked from."],
  ["Will my custom filter stay up to date?", "Yes. Your changes are saved as a layer on top of the base filter. When NeverSink releases a new version, your changes are applied to it again automatically. If a change no longer fits, you're told exactly which one."],
  ["Can I sync filters to my Path of Exile account?", "Not yet. Account sync is coming once Grinding Gear Games approves the app for their official API. Until then, download filters here or keep them updated with the desktop app."],
  ["Can I help?", "Yes, please. The code is open on GitHub. Ideas, bug reports and contributions are all welcome."],
];

export default function About() {
  return (
    <SiteShell active="/about">
      <div className="flex w-full flex-col gap-10 px-4 py-12 md:px-8">
        <header className="flex flex-col gap-3">
          <h1 className="font-display text-display-md text-primary">About PoE2 Filters</h1>
          <p className="text-lg text-secondary">
            PoE2 Filters is a free, community home for Path of Exile 2 loot filters: browse, preview, customize, share and keep filters up to
            date, on this website and in the desktop app.
          </p>
        </header>
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-display-xs text-primary">Built by one player, for everyone</h2>
          <p className="text-md text-secondary">
            This isn't a company. It's built and run by one Path of Exile 2 player who wanted great filters to be easy and current for
            everybody, on every device. It's free, it stays free, and it's open to contributors.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button href="/filters">Browse filters</Button>
            <Button color="secondary" href="https://github.com/mohamedmoheyeldin/poe2-filters">Contribute on GitHub</Button>
          </div>
        </section>
        <section className="flex flex-col gap-3 rounded-xl border border-brand bg-secondary p-5">
          <h2 className="text-lg font-semibold text-primary">Account sync is coming</h2>
          <p className="text-md text-secondary">
            We're working with Grinding Gear Games' official API rules to let you sync filters straight to your Path of Exile account,
            including on console. Our goal is to offer it free for everyone. Until then, download filters here or keep them updated with the
            PoE2 Filters app.
          </p>
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="font-display text-display-xs text-primary">Questions</h2>
          {FAQ.map(([q, a]) => (
            <details key={q} className="group rounded-lg border border-secondary bg-secondary px-4 py-3">
              <summary className="cursor-pointer text-md font-semibold text-primary outline-focus-ring focus-visible:outline-2">{q}</summary>
              <p className="mt-2 text-md text-secondary">{a}</p>
            </details>
          ))}
        </section>
        <p className="text-sm text-tertiary">
          PoE2 Filters is not affiliated with or endorsed by Grinding Gear Games. Path of Exile is a trademark of Grinding Gear Games. All
          credit for the base filters goes to NeverSink.
        </p>
      </div>
    </SiteShell>
  );
}
