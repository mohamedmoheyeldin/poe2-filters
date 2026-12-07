/** Site header and footer for the React pages (one primary action: Get a filter). */
import { useEffect, useState, type ReactNode } from "react";
import { Menu02, XClose } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { getFeatures, getMe, type Me } from "@/lib/api";
import { cx } from "@/utils/cx";

const NAV = [
  { href: "/filters", label: "Filters" },
  { href: "/charts", label: "Top lists" },
  { href: "/editor", label: "Editor" },
  { href: "/#download", label: "Desktop app" },
  { href: "/about", label: "About" },
];

export function SiteShell({ children, active }: { children: ReactNode; active?: string }) {
  const [me, setMe] = useState<Me | null>(null);
  const [poeSync, setPoeSync] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    getMe().then(setMe);
    getFeatures().then((f) => setPoeSync(f.poeSync));
  }, []);
  return (
    <div className="flex min-h-dvh flex-col bg-primary">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-secondary bg-primary/95 backdrop-blur">
        <div className="flex h-16 w-full items-center gap-6 px-4 md:px-8">
          <a href="/" className="flex items-center gap-2 outline-focus-ring focus-visible:outline-2">
            <img src="/img/logo-emblem.png" alt="" width={36} height={36} className="size-9" />
            <span className="font-display text-lg text-primary">PoE2 Filters</span>
          </a>
          <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                aria-current={active === n.href ? "page" : undefined}
                className={cx(
                  "rounded-md px-3 py-2 text-sm font-semibold outline-focus-ring transition focus-visible:outline-2",
                  active === n.href ? "bg-secondary text-primary" : "text-tertiary hover:bg-secondary hover:text-secondary",
                )}
              >
                {n.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto hidden items-center gap-3 md:flex">
            {me ? <span className="text-sm text-tertiary">Signed in as <b className="text-secondary">{me.account_name}</b></span> : poeSync ? <a href="/oauth/start?flow=web" className="text-sm font-semibold text-tertiary hover:text-secondary">Sign in</a> : null}
            <Button size="sm" href="/editor">Get a filter</Button>
          </div>
          <button type="button" className="ml-auto rounded-md p-2 text-secondary md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <XClose className="size-5" /> : <Menu02 className="size-5" />}
          </button>
        </div>
        {open && (
          <nav aria-label="Main" className="flex flex-col gap-1 border-t border-secondary px-4 py-3 md:hidden">
            {NAV.map((n) => <a key={n.href} href={n.href} className="rounded-md px-3 py-2 text-md font-semibold text-secondary hover:bg-secondary">{n.label}</a>)}
            <Button size="md" href="/editor" className="mt-2">Get a filter</Button>
          </nav>
        )}
      </header>
      <main id="main" className="flex-1">{children}</main>
      <footer className="border-t border-secondary">
        <div className="flex w-full flex-col items-center gap-3 px-4 py-8 text-center text-sm text-tertiary md:px-8">
          <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-5 gap-y-1 font-medium text-secondary">
            <a className="hover:text-primary" href="/about">About</a>
            <a className="hover:text-primary" href="/privacy">Privacy</a>
            <a className="hover:text-primary" href="/terms">Terms</a>
            <a className="hover:text-primary" href="/contact">Contact</a>
            <a className="hover:text-primary" href="https://github.com/mohamedmoheyeldin/poe2-filters">GitHub</a>
          </nav>
          <p>Base filters by <a className="underline hover:text-secondary" href="https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2">NeverSink</a>. Built with open-source software. <a className="underline hover:text-secondary" href="/about#credits">Credits</a></p>
          <p>This site is fan-made and not affiliated with Grinding Gear Games in any way.</p>
        </div>
      </footer>
    </div>
  );
}

export function PageHeader({ title, lead, actions }: { title: string; lead?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 border-b border-secondary pb-6 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-display-sm text-primary">{title}</h1>
        {lead && <p className="max-w-3xl text-md text-tertiary">{lead}</p>}
      </div>
      {actions && <div className="flex gap-3">{actions}</div>}
    </div>
  );
}
