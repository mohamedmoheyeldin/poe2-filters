/**
 * /console: the full workaround for PlayStation and Xbox players, until Grinding Gear Games approves
 * account sync: pick or make a filter here, copy it, link the console on pathofexile.com, paste the
 * filter into a new item filter there, pick it in game, and paste again to update. Each screen has
 * a drawing (design/console-steps.mjs), not a screenshot: pathofexile.com's pages may change.
 */
import type { ReactNode } from "react";
import { LinkExternal01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Disclosure, PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";

const POE = "https://www.pathofexile.com";
const b = (s: string) => <b className="text-primary">{s}</b>;
const a = (href: string, s: string) => <a className="underline hover:text-primary" href={href}>{s}</a>;

interface Step { img: string; alt: string; title: string; text: ReactNode }

const PARTS: { where: string; lead: string; steps: Step[] }[] = [
  {
    where: "On poe2filters.com",
    lead: "Choose your filter and copy it. Use a computer if you can: the text is long, and phones sometimes cut it short.",
    steps: [
      { img: "1-pick", alt: "The Filters page with a filter card highlighted, and the buttons Customize it and Download.", title: "Pick or make a filter",
        text: <>Open {a("/filters", "Filters")} and choose one that fits how you play, or start from scratch in the {a("/editor", "editor")}. Press {b("Customize it")} on a filter to open it in the editor, change anything you like, and check it in the Preview.</> },
      { img: "2-export", alt: "The editor's Export menu, with For Xbox or PlayStation highlighted.", title: "Open the console export",
        text: <>In the editor, open {b("Export")} at the bottom and choose {b("For Xbox or PlayStation")}. The filter is built with every change you made.</> },
      { img: "3-copy", alt: "The Use this filter on Xbox or PlayStation window, with the Copy the filter text button highlighted and Copied shown next to it.", title: "Copy the filter text",
        text: <>Press {b("Copy the filter text")}. The whole filter is now on your clipboard, ready to paste. The window also tells you how big it is.</> },
    ],
  },
  {
    where: "On pathofexile.com",
    lead: "Grinding Gear Games' own site, where your account keeps its item filters. Sign in with the account you play on.",
    steps: [
      { img: "4-link", alt: "pathofexile.com's Manage Account page, Secondary Login section, with Connect buttons for PlayStation and Xbox highlighted.", title: "Link your console (only once)",
        text: <>Sign in at {a(`${POE}/login`, "pathofexile.com")}, click your account name, then {b("Manage Account")}. Under {b("Secondary Login")}, press {b("Connect")} next to PlayStation or Xbox and sign in with that account. Already linked? Skip this step.</> },
      { img: "5-item-filters", alt: "Your pathofexile.com profile with the Item Filters tab and the Create filter button highlighted.", title: "Open your Item Filters",
        text: <>Click your account name to open your profile, then the {b("Item Filters")} tab. Start a new filter with the button to create one.</> },
      { img: "6-paste", alt: "The new filter form: name poe2filters Torch, game Path of Exile 2, platform PlayStation, and the pasted filter text in the big box, with a Save button.", title: "Paste it and save",
        text: <>Give it a name you'll recognize (it's the name you'll pick in game). Choose {b("Path of Exile 2")}, and if the form asks for a platform, the console you play on. Click into the big filter box, paste ({b("Ctrl+V")}, or long-press and Paste on a phone), and save. Keep it private unless you want others to find it.</> },
    ],
  },
  {
    where: "On your console",
    lead: "The game reads your account's filters when it loads.",
    steps: [
      { img: "7-in-game", alt: "The game's Options, Game tab, with the Item Filter list open and poe2filters Torch highlighted.", title: "Pick it in game",
        text: <>Start Path of Exile 2 and open {b("Options › Game")}. At the top, open the {b("Item Filter")} list, choose your filter by its name, and save. It works from the next area you load.</> },
    ],
  },
];

function StepRow({ s, n }: { s: Step; n: number }) {
  return (
    <li className="p2-plate grid items-center gap-5 rounded-xl border p-5 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex items-center justify-center gap-3">
          <span className="grid size-9 shrink-0 rotate-45 place-items-center border border-brand bg-primary" aria-hidden><b className="-rotate-45 font-display text-md text-brand-secondary">{n}</b></span>
          <h3 className="font-display text-xl text-primary">{s.title}</h3>
        </span>
        <p className="text-md text-secondary">{s.text}</p>
      </div>
      <img src={`/img/console/step-${s.img}.svg`} width={640} height={400} loading="lazy" alt={s.alt} className="block h-auto w-full rounded-lg border border-secondary" />
    </li>
  );
}

const PROBLEMS: { q: string; a: ReactNode }[] = [
  { q: "There's no Connect button, or the console account is already linked", a: <>
    <p>Each PlayStation or Xbox account can be linked to one Path of Exile account. If yours is linked to another one (an old account, or a family member's), sign in to that account and put the filter there, or disconnect it there first.</p>
    <p>Sign in on the website with the same account your console plays on.</p></> },
  { q: "My filter isn't in the game's Item Filter list", a: <>
    <p>Check three things on the Item Filters page: the filter is saved for {b("Path of Exile 2")} (not Path of Exile 1), it's on the account your console is linked to, and, if the form had a platform choice, it's set to your console.</p>
    <p>Then go back to the character select screen and in again, or restart the game, so it reads your account's filters again.</p></> },
  { q: "The text won't paste, or only part of it pasted", a: <>
    <p>Filters are long: thousands of lines. Some phones and tablets cut very long text when copying. Use a computer if you can. To check, scroll to the end of the box on pathofexile.com: the last lines should match the end of the filter in the editor's Filter Output.</p>
    <p>If the site refuses the filter as too long, pick a stricter level or turn off extras you don't need (custom rules), then copy it again. pathofexile.com doesn't publish an exact size limit.</p></> },
  { q: "It saved, but nothing changed in game", a: <>
    <p>Pick the filter again in {b("Options › Game › Item Filter")}, save, and load a new area: the game applies a filter when an area loads. Make sure you picked your new filter and not one with a similar name.</p>
    <p>Players on the official forum have reported very large filters failing to load on console without an error. If that happens, try a stricter version of the same filter.</p></> },
  { q: "The site says the filter has an error", a: <>
    <p>Paste the whole text exactly as copied, from the first line to the last, without editing it. A missing start or end is the usual cause. Copy it again from the editor and paste over everything in the box.</p></> },
];

export default function Console() {
  let n = 0;
  return (
    <SiteShell active="/filters">
      <PageHeader
        kicker="PlayStation and Xbox"
        title="Filters on console, step by step"
        lead="Consoles can't open filter files, but your Path of Exile account can hold them. Until one-click account sync is approved by Grinding Gear Games, this is the way: make your filter here, paste it on pathofexile.com, and pick it in game. About five minutes the first time, one minute after that."
        actions={<>
          <Button size="lg" href="/filters">Find a filter</Button>
          <Button size="lg" color="secondary" iconTrailing={LinkExternal01} href={`${POE}/login`}>Open pathofexile.com</Button>
        </>}
      />

      <Section title="What you need">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Panel title="A browser">
            <p className="text-md text-secondary">On a computer is easiest. A phone or tablet works too, but very long filters can get cut when copied there.</p>
          </Panel>
          <Panel title="Your Path of Exile account">
            <p className="text-md text-secondary">The one your console plays on. No account yet? Make one free on pathofexile.com, then link your console in step 4.</p>
          </Panel>
          <Panel title="Sounds on console">
            <p className="text-md text-secondary">Console filters play the game's built-in sounds only. A custom sound is an .mp3 file that the PC game reads from the folder next to the filter. A console gets its filter from your pathofexile.com account, which holds the filter's text and nothing else, so there is nowhere to put sound files. Every filter here uses the game's sounds by default, and the console export never includes sound files, so nothing goes silent.</p>
          </Panel>
          <Panel title="Nothing else">
            <p className="text-md text-secondary">No app, no sign-in here, no payment. Everything on poe2filters.com is free.</p>
          </Panel>
        </div>
      </Section>

      {PARTS.map((p) => (
        <Section key={p.where} title={p.where} lead={p.lead}>
          <ol className="flex flex-col gap-4">
            {p.steps.map((s) => <StepRow key={s.img} s={s} n={++n} />)}
          </ol>
        </Section>
      ))}

      <Section title="Updating it later" lead="When the filter gets a new version, or you change it in the editor. Keep the same name and you never have to pick it in game again.">
        <ol className="flex flex-col gap-4">
          <StepRow n={1} s={{ img: "8-update", alt: "Your filter on pathofexile.com's Item Filters page with the Edit button highlighted, and the four update steps.", title: "Paste over the old text",
            text: <>Copy the new version here (steps 2 and 3). On pathofexile.com, open {b("Item Filters")} and edit your filter. Click into the box, select all the old text ({b("Ctrl+A")}), paste ({b("Ctrl+V")}) and save. The game uses the new version from the next area you load.</> }} />
        </ol>
        <Panel tone="brand">
          <p className="text-md text-secondary">
            Coming: one-click sync, where poe2filters.com puts the filter on your account and keeps it updated for you. It's waiting on Grinding Gear Games' approval. Until then, the steps above work today.
          </p>
        </Panel>
      </Section>

      <Section id="adaptive" title="Adaptive Filtering on console" lead="Adaptive Filtering is not available on PlayStation or Xbox. It needs the game's log file and filter folder on the computer the game runs on, and consoles have neither.">
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="What works today: changing strictness by hand">
            <p className="text-md text-secondary">Every filter here has a static version that works on PlayStation and Xbox. Pick your class and a strictness by hand on {a("/filters", "Filters")} or in the {a("/editor", "editor")}. Nothing about strictness changes by itself on console: when you want a stricter or looser one, copy the new version and paste it over the old one on pathofexile.com.</p>
          </Panel>
          <Panel title="What's next" tone="brand">
            <p className="text-md text-secondary">I'm exploring different ways to do this within Grinding Gear Games' rules. If I find a way to make Adaptive Filtering work directly with your Path of Exile account, I'll be the first to bring it, as long as it meets GGG's rules.</p>
            <p className="text-sm text-tertiary">{a("/adaptive", "How Adaptive Filtering works")}</p>
          </Panel>
        </div>
      </Section>

      <Section title="If something goes wrong">
        <div className="flex flex-col gap-3">
          {PROBLEMS.map((p) => <Disclosure key={p.q} title={p.q}>{p.a}</Disclosure>)}
        </div>
      </Section>

      <Section last title="Good to know">
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="Is this allowed?">
            <p className="text-md text-secondary">Yes. Item filters are a built-in feature of the game, and pathofexile.com is Grinding Gear Games' own place to keep them. This site never signs in for you and never sees your password.</p>
          </Panel>
          <Panel title="Playing on PC instead?">
            <p className="text-md text-secondary">Easier: download the .filter file into Documents › My Games › Path of Exile 2, or let the {a("/desktop", "desktop app")} keep your filters current for you.</p>
          </Panel>
        </div>
        <p className="text-sm text-tertiary">The pictures on this page are drawings, not screenshots: pathofexile.com's real pages look different and can change. Follow the labels: your account's Item Filters, a new filter for Path of Exile 2, and the box to paste into.</p>
      </Section>
    </SiteShell>
  );
}
