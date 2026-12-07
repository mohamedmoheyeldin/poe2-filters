/**
 * /console: how PlayStation and Xbox players get a poe2filters.com filter onto their Path of Exile
 * account. Consoles can't read files, so the filter goes through pathofexile.com: link the console
 * account once, paste the filter there, pick it in game.
 */
import type { ReactNode } from "react";
import { LinkExternal01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Disclosure, PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";

const POE = "https://www.pathofexile.com";

const ONCE: { title: string; text: ReactNode }[] = [
  { title: "Sign in on pathofexile.com", text: <>On a phone or computer, sign in at <a className="underline hover:text-primary" href={`${POE}/login`}>pathofexile.com</a>. No account yet? Make one there; it's free.</> },
  { title: "Link your console account", text: <>Click your account name at the top, then <b className="text-primary">Manage Account</b>. Under <b className="text-primary">Secondary Login</b>, choose <b className="text-primary">Connect</b> next to PlayStation (Sony) or Xbox (Microsoft) and sign in with that account.</> },
];

const EACH: { title: string; text: ReactNode }[] = [
  { title: "Copy the filter here", text: <>Open a filter on <a className="underline hover:text-primary" href="/filters">the Filters page</a> or in <a className="underline hover:text-primary" href="/editor">the editor</a>. In the editor, open <b className="text-primary">Export › For Xbox or PlayStation</b> (or <b className="text-primary">Export › Copy the filter text</b>). On a filter's page, download it and open the file to copy its text.</> },
  { title: "Open your Item Filters", text: <>On pathofexile.com, click your account name, then the <b className="text-primary">Item Filters</b> tab on your profile.</> },
  { title: "Make a new filter and paste", text: <>Create a new filter, give it a name you'll recognise (like “poe2filters Strict”), set the game to <b className="text-primary">Path of Exile 2</b>, paste the whole text into the filter box, and save. Keep it private unless you want others to see it.</> },
  { title: "Pick it in game", text: <>On your console, open <b className="text-primary">Options › Game</b>. Under <b className="text-primary">Item Filter</b> at the top, choose the filter by its name and save.</> },
];

function Steps({ items, start = 1 }: { items: { title: string; text: ReactNode }[]; start?: number }) {
  return (
    <ol className="grid gap-4 md:grid-cols-2">
      {items.map((s, i) => (
        <li key={s.title} className="p2-plate flex flex-col gap-2 rounded-xl border p-5">
          <span className="flex items-center gap-3">
            <span className="grid size-8 shrink-0 rotate-45 place-items-center border border-brand bg-primary" aria-hidden><b className="-rotate-45 font-display text-sm text-brand-secondary">{start + i}</b></span>
            <h3 className="font-display text-lg text-primary">{s.title}</h3>
          </span>
          <p className="text-md text-secondary">{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

export default function Console() {
  return (
    <SiteShell active="/filters">
      <PageHeader
        kicker="PlayStation and Xbox"
        title="Filters on console"
        lead="Consoles can't load filter files, but your Path of Exile account can hold them. Put a filter on your account at pathofexile.com and it shows up in the game's options, on any platform you play on."
        actions={<>
          <Button size="lg" href="/filters">Find a filter</Button>
          <Button size="lg" color="secondary" iconTrailing={LinkExternal01} href={`${POE}/login`}>Open pathofexile.com</Button>
        </>}
      />
      <Section title="Once: link your console" lead="So the website and your console share the same filters.">
        <Steps items={ONCE} />
      </Section>
      <Section title="For each filter" lead="About two minutes. Do it again whenever you want a newer version.">
        <Steps items={EACH} start={3} />
        <Panel tone="brand">
          <p className="text-md text-secondary">
            Buttons on pathofexile.com sometimes get new names. If one looks different, follow the labels on the page: you're always looking for your account's <b className="text-primary">Item Filters</b>, a new filter for <b className="text-primary">Path of Exile 2</b>, and a box to paste the filter text into.
          </p>
        </Panel>
      </Section>
      <Section last title="Questions">
        <div className="flex flex-col gap-3">
          <Disclosure title="Does the filter update by itself?">
            <p>Not on console yet. A filter you pasted stays as it was. When the filter gets a new version here (you'll see it on its page), copy it again and paste it over the old text on pathofexile.com. Sending filters straight to your account from this site is waiting on Grinding Gear Games' approval.</p>
          </Disclosure>
          <Disclosure title="I saved it but it isn't in the game's list.">
            <p>Check the filter is set to Path of Exile 2 (not Path of Exile 1) and that your console account is linked under Manage Account › Secondary Login. Then restart the game, or go to the character select screen and back, so it loads your account's filters again.</p>
          </Disclosure>
          <Disclosure title="Is this allowed?">
            <p>Yes. Item filters are a built-in game feature, and pathofexile.com is Grinding Gear Games' own place to keep them. This site never signs in for you and never sees your password.</p>
          </Disclosure>
          <Disclosure title="I play on PC.">
            <p>Easier: download the .filter file into Documents › My Games › Path of Exile 2, or let the <a className="underline hover:text-primary" href="/desktop">desktop app</a> keep NeverSink's filters current for you.</p>
          </Disclosure>
        </div>
      </Section>
    </SiteShell>
  );
}
