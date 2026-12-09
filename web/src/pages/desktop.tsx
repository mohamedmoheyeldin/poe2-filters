/**
 * /desktop: the desktop app's product page. What it does, how it keeps filters and itself up to
 * date, what it needs, and the downloads (Windows, macOS and Linux).
 * The screenshots are the real app UI (design/app-screenshots.cjs renders them).
 */
import { useEffect, useState, type ReactNode } from "react";
import { Bell01, CheckVerified01, Download01, Edit05, FolderCheck, Globe01, RefreshCcw01, ShieldTick } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Disclosure, PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { Skeleton } from "@/components/poe2/states";
import { getDownloadInfo, type DownloadInfo } from "@/lib/site-info";
import { APP_VERSION } from "@shared/version";


const RELEASES = "https://github.com/mohamedmoheyeldin/poe2-filters/releases/latest";
const SIGNING_POLICY = "https://github.com/mohamedmoheyeldin/poe2-filters/blob/main/docs/CODE_SIGNING.md";
const mb = (b?: number) => (b ? `${(b / 1048576).toFixed(1)} MB` : "");

const FEATURES: { icon: typeof Download01; title: string; text: ReactNode }[] = [
  { icon: FolderCheck, title: "Finds your game folder", text: "Documents › My Games › Path of Exile 2 on Windows (OneDrive too), every Steam library on Linux, Proton included, and Documents or Application Support on a Mac. Or pick it yourself." },
  { icon: RefreshCcw01, title: "Updates in the background", text: "Only when you click, at login, every 3 hours, daily or weekly. Close the window and it waits next to the clock (in the menu bar on a Mac), or turn that off and closing quits it completely. The app updates itself too." },
  { icon: Edit05, title: "Never overwrites your edits", text: "Turn on Keep my edits and any filter file you changed by hand is left alone. It only ever removes files it put there itself." },
  { icon: Bell01, title: "Tells you what changed", text: "A notification when a background update lands, and NeverSink's own changelog inside the app." },
  { icon: CheckVerified01, title: "The exact names to pick in game", text: "Before you save, the app lists exactly which filters go in your game folder and the name to choose in Options › Game › Item Filter. Copy it with one click." },
  { icon: Globe01, title: "Every filter on this site", text: "Browse the site's own looks and the filters players share here, or paste a share link from the editor. They install and update just like NeverSink's." },
];

const STEPS = [
  { title: "Install and open it", text: "Run the installer. The app finds your Path of Exile 2 folder by itself." },
  { title: "Pick your filters", text: "NeverSink's styles and strictness levels, filters from this site, or your own from the editor's share link." },
  { title: "Choose when to update", text: "Daily is a good default. The app then waits quietly next to the clock and checks on time. Prefer it gone when closed? Turn off Keep running in Settings." },
  { title: "Select it in game", text: "Options › Game › Item Filter, and pick the name the app shows you. Done: it stays current from now on." },
];

export default function Desktop() {
  // undefined while loading, null when the download server can't be reached.
  const [dl, setDl] = useState<DownloadInfo | null | undefined>(undefined);
  useEffect(() => { void getDownloadInfo().then(setDl); }, []);
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const isLinux = /Linux/.test(ua) && !/Android/.test(ua);
  const isMac = /Macintosh|Mac OS X/.test(ua) && !/iPhone|iPad/.test(ua);
  const system = isLinux ? "Linux" : isMac ? "Mac" : "Windows";

  return (
    <SiteShell active="/desktop">
      <PageHeader
        kicker="Free desktop app"
        title="Your loot filter, always up to date"
        lead="A small app for Windows, Mac and Linux that puts NeverSink's filters, this site's filters and your own straight into your game folder, and keeps them and itself up to date in the background. Pick once, play forever."
        actions={
          dl ? (
            <>
              <Button size="xl" iconLeading={Download01} href="#download">Download</Button>
              <p className="w-full text-sm text-tertiary">{APP_VERSION} · Free for Windows, Mac and Linux · <a className="underline hover:text-secondary" href="/desktop/whats-new">What's new</a></p>
            </>
          ) : dl === undefined ? <Skeleton className="h-12 w-72 rounded-lg" label="Loading downloads" />
            : <Button size="xl" iconLeading={Download01} href="#download">Download</Button>
        }
      />

      <Section label="The app">
        <figure className="p2-plate mx-auto w-full max-w-3xl overflow-hidden rounded-xl border">
          <img src="/img/app/app-top.webp" width={1600} height={1152} alt="The PoE2 Filter app: its title band, then the Filters list with a search box, quick picks like Campaign, Maps and Endgame, and poe2filters.com filters such as Emberforge Strict (added)." className="block h-auto w-full" />
        </figure>
      </Section>

      <Section title="What it does" lead="Everything NeverSink's filters need on your PC, and nothing else.">
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.title}>
              <Panel className="h-full">
                <span className="mx-auto grid size-10 place-items-center rounded-lg border border-brand bg-primary text-brand-secondary" aria-hidden><f.icon className="size-5" /></span>
                <h3 className="font-display text-lg text-primary">{f.title}</h3>
                <p className="text-md text-secondary">{f.text}</p>
              </Panel>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Set up in a minute" lead="Four steps, once.">
        <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="p2-plate p2-center flex flex-col gap-2 rounded-xl border p-5">
              <span className="flex items-center gap-3">
                <span className="grid size-8 shrink-0 rotate-45 place-items-center border border-brand bg-primary" aria-hidden><b className="-rotate-45 font-display text-sm text-brand-secondary">{i + 1}</b></span>
                <h3 className="font-display text-lg text-primary">{s.title}</h3>
              </span>
              <p className="text-md text-secondary">{s.text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="How updating works" lead="Two kinds of updates, both automatic, both safe to leave alone.">
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Your filters">
            <ul className="flex list-disc flex-col gap-2 pl-5 text-md text-secondary marker:text-brand-secondary">
              <li>On your schedule, the app asks GitHub for the newest version of NeverSink's filters, and this site for new versions of the filters you added here (one tiny request each).</li>
              <li>It compares each filter you picked with the file in your game folder and downloads only what changed.</li>
              <li>A filter you deleted by mistake comes back. A filter you edited stays as you left it, with Keep my edits on.</li>
              <li>Updated while the game is open? Pick the filter again in the options to load it.</li>
            </ul>
          </Panel>
          <Panel title="The app itself">
            <ul className="flex list-disc flex-col gap-2 pl-5 text-md text-secondary marker:text-brand-secondary">
              <li>The app looks for a new version when it opens and once a day in the background, and installs it by itself. You never download it again.</li>
              <li>Every update is signed: the app checks the signature before it installs anything, then opens again.</li>
              <li>Your settings and the filters in your game folder stay exactly as they are.</li>
              <li>Works on Windows and the Linux AppImage. The .deb and .rpm tell you when a new version is here to download.</li>
            </ul>
          </Panel>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <figure className="flex flex-col gap-2">
            <img src="/img/app/app-updates.webp" width={1600} height={1152} loading="lazy" alt="The app's Settings: When you close the window, with Keep running in the background checked, then Updates: Only when I click, At login, Every 3 hours, Daily (chosen) and Weekly." className="p2-plate block h-auto w-full rounded-xl border" />
            <figcaption className="text-center text-sm text-tertiary">Pick when to update, then the exact names to choose in game.</figcaption>
          </figure>
          <figure className="flex flex-col gap-2">
            <img src="/img/app/app-site.webp" width={1600} height={1152} loading="lazy" alt="The app's Filters from poe2filters.com section: a search box, cards for Emberforge Strict (added), Deadeye Bow Leveling and Neon Rift Very Strict, and a box to paste your own share link." className="p2-plate block h-auto w-full rounded-xl border" />
            <figcaption className="text-center text-sm text-tertiary">Add filters from this site, or your own from a share link.</figcaption>
          </figure>
        </div>
      </Section>

      <Section id="download" title="Download" lead={`${APP_VERSION}. Pick the one for your computer${dl ? ` (this looks like ${system}, so its button is highlighted)` : ""}. Free, open source, no account needed.`}>
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="Windows">
            <p className="text-md text-secondary">Windows 10 or 11, 64-bit. Updates itself.</p>
            <div className="mt-auto flex flex-wrap gap-2">
              <DlButton dl={dl} kind="windows" label="Installer (.exe)" primary={!isLinux && !isMac} />
              <DlButton dl={dl} kind="windows-msi" label=".msi" />
            </div>
          </Panel>
          <Panel title="Linux">
            <p className="text-md text-secondary">64-bit desktops with WebKitGTK 4.1 (preinstalled on most). The AppImage updates itself; make it executable first.</p>
            <div className="mt-auto flex flex-wrap gap-2">
              <DlButton dl={dl} kind="linux-appimage" label="AppImage" primary={isLinux} />
              <DlButton dl={dl} kind="linux-deb" label=".deb" />
              <DlButton dl={dl} kind="linux-rpm" label=".rpm" />
            </div>
          </Panel>
          <Panel title="macOS">
            <p className="text-md text-secondary">One app for Apple Silicon and Intel Macs. Updates itself. The first time you open it, go to System Settings › Privacy & Security and click Open Anyway.</p>
            <div className="mt-auto flex flex-wrap gap-2">
              <DlButton dl={dl} kind="mac" label="Disk image (.dmg)" primary={isMac} />
            </div>
          </Panel>
        </div>
        <p className="text-sm text-tertiary">Playing on PlayStation or Xbox? <a className="underline hover:text-secondary" href="/console">Here's how to get a filter onto your account</a>.</p>
        <p className="text-sm text-tertiary">Free code signing provided by <a className="underline hover:text-secondary" href="https://about.signpath.io">SignPath.io</a>, certificate by <a className="underline hover:text-secondary" href="https://signpath.org">SignPath Foundation</a>. <a className="underline hover:text-secondary" href={SIGNING_POLICY}>Code signing policy</a></p>
        {dl === null && <p className="text-md text-tertiary">The download server didn't answer. Every version is also on <a className="underline hover:text-secondary" href={RELEASES}>GitHub</a>.</p>}
      </Section>

      <Section title="Good to know">
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="Private by design">
            <ShieldTick className="mx-auto size-5 text-brand-secondary" aria-hidden /><p className="text-md text-secondary">The app talks only to GitHub (for NeverSink's filters and its own updates) and to poe2filters.com. It never talks to Grinding Gear Games, and it has no ads or trackers.</p>
          </Panel>
          <Panel title="Open source">
            <p className="text-md text-secondary">Every line is on <a className="underline hover:text-primary" href="https://github.com/mohamedmoheyeldin/poe2-filters">GitHub</a>. The filters are NeverSink's own, straight from <a className="underline hover:text-primary" href="https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2">NeverSink's repository</a>.</p>
          </Panel>
        </div>
      </Section>

      <Section last title="Questions">
        <div className="flex flex-col gap-3">
          <Disclosure title="Windows says “Windows protected your PC”. Is it safe?">
            <p>Code signing through SignPath Foundation is being set up. Until a signed release is out, SmartScreen doesn't know the app: choose <b>More info</b>, then <b>Run anyway</b>. The source is public and every release is built by GitHub from it. See the <a className="underline hover:text-primary" href={SIGNING_POLICY}>code signing policy</a>.</p>
          </Disclosure>
          <Disclosure title="Can it install filters I made on this site?">
            <p>Yes. Find it under <b>Filters from poe2filters.com</b> in the app, or press <b>Share link</b> in the editor and paste the link into <b>Your own filter</b>. The app installs it and keeps it updated: when NeverSink updates his filters, your changes are put on top of the new version.</p>
          </Disclosure>
          <Disclosure title="Does it slow down my PC or the game?">
            <p>No. With the window closed it has no window open at all: it sleeps, and wakes every 15 minutes only to see if an update is due. Don't want it running? Turn off <b>Keep running in the background</b> in Settings, and closing the window quits it completely.</p>
          </Disclosure>
          <Disclosure title="How do I remove it?">
            <p>Press <b>Remove everything…</b> at the bottom of the app first: it deletes the filters it installed, stops background updates and clears its settings. Then uninstall it as usual.</p>
          </Disclosure>
        </div>
      </Section>
    </SiteShell>
  );
}

function DlButton({ dl, kind, label, primary }: { dl: DownloadInfo | null | undefined; kind: string; label: string; primary?: boolean }) {
  if (dl === undefined) return <Skeleton className="h-10 w-32 rounded-lg" label="Loading" />;
  if (dl && !dl.files[kind]) return null;
  return (
    <Button size="md" color={primary ? "primary" : "secondary"} iconLeading={primary ? Download01 : undefined} href={dl ? `/download/${kind}` : RELEASES}>
      {label}{dl ? <span className="font-normal opacity-75"> · {mb(dl.files[kind].size)}</span> : null}
    </Button>
  );
}
