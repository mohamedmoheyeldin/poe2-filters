/** Site header and footer for the React pages (one primary action: Get a filter). */
import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, Globe01, Menu02, XClose } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { SITE_VERSION } from "@shared/version";
import { getFeatures, getMe, type Me } from "@/lib/api";
import { cx } from "@/utils/cx";
import { getUpdates, type Updates } from "@/lib/site-info";
import { onBusy } from "@/lib/busy";
import { basePath, href, isTranslated, lang, LANG_NAMES, LANGS, locale, SAVED_LANG, t, type Lang } from "@/i18n";
import { UI } from "@/i18n/ui";
import { localPath } from "@shared/i18n";
import { langSwitchUrl } from "@/lib/lang-switch";

const NAV = ["/filters", "/adaptive", "/editor", "/guide", "/desktop", "/about"].map((p) => ({ href: href(p), base: p, label: t(UI.nav[p]) }));

const savedLang = (): Lang | null => { try { return localStorage.getItem(SAVED_LANG) as Lang | null; } catch { return null; } };
const saveLang = (l: Lang) => { try { localStorage.setItem(SAVED_LANG, l); } catch { /* private mode */ } };
/** The same page in another language, or that language's home page when this page isn't translated. */
const switchTo = (l: Lang) => { const url = langSwitchUrl(l, basePath, location); if (url) { saveLang(l); location.assign(url); } };

/** The language picker: a plain select (the site's own dropdown look), in the header and the footer. */
export function LangPicker({ className }: { className?: string }) {
  return (
    <label className={cx("flex items-center gap-1.5 text-sm text-tertiary", className)}>
      <span className="sr-only">{t(UI.language)}</span>
      <Globe01 aria-hidden className="size-4 shrink-0 text-brand-secondary" />
      <select value={lang} onChange={(e) => switchTo(e.target.value as Lang)}
        className="rounded-md border border-secondary bg-primary px-2 py-1 text-sm text-secondary outline-focus-ring focus-visible:outline-2">
        {LANGS.map((l) => <option key={l} value={l} lang={l}>{LANG_NAMES[l]}</option>)}
      </select>
    </label>
  );
}

/** On an English page, offer the visitor's own language once (when the browser asks for one the site has). */
function LangSuggest() {
  const [want, setWant] = useState<Lang | null>(null);
  useEffect(() => {
    if (lang !== "en" || savedLang() || !isTranslated(basePath)) return;
    const l = (navigator.languages?.[0] ?? navigator.language ?? "").slice(0, 2).toLowerCase() as Lang;
    if (l !== "en" && (LANGS as readonly string[]).includes(l)) setWant(l);
  }, []);
  if (!want) return null;
  return (
    <div lang={want} role="note" className="flex flex-wrap items-center justify-center gap-3 border-b border-secondary bg-secondary px-4 py-2 text-sm text-secondary">
      <span>{UI.suggest[want]}</span>
      <Button size="sm" onClick={() => switchTo(want)}>{UI.suggestGo[want]}</Button>
      <Button size="sm" color="tertiary" onClick={() => { saveLang("en"); setWant(null); }}>{UI.suggestNo[want]}</Button>
    </div>
  );
}

/** On an English-only page, for a visitor who chose another language. */
function EnglishOnlyNote() {
  const [l, setL] = useState<Lang | null>(null);
  useEffect(() => { const s = savedLang(); if (lang === "en" && s && s !== "en" && !isTranslated(basePath)) setL(s); }, []);
  if (!l) return null;
  return <p lang={l} role="note" className="border-b border-secondary bg-secondary px-4 py-2 text-center text-sm text-tertiary">{UI.englishOnly[l]} <a className="underline hover:text-secondary" href={localPath("/", l)}>{LANG_NAMES[l]}</a></p>;
}

/** Shown when the Worker stops answering (lib/busy.ts): what still works, and that the rest is back soon. */
export function BusyNote() {
  const [busy, setBusy] = useState(false);
  useEffect(() => onBusy(setBusy), []);
  if (!busy) return null;
  return (
    <output className="block border-b border-secondary bg-secondary px-4 py-2 text-center text-sm text-secondary">
      <span className="font-semibold text-primary">{t(UI.busy.title)}</span> {t(UI.busy.text)}
    </output>
  );
}

export function SiteShell({ children, active }: { children: ReactNode; active?: string }) {
  const [me, setMe] = useState<Me | null>(null);
  const [poeSync, setPoeSync] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    void getMe().then(setMe);
    void getFeatures().then((f) => setPoeSync(f.poeSync));
  }, []);
  return (
    <div className="p2-page flex min-h-dvh flex-col bg-primary">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2">{t(UI.skip)}</a>
      <BusyNote />
      <LangSuggest />
      <EnglishOnlyNote />
      <header className="p2-header sticky top-0 z-30 backdrop-blur">
        <div className="flex h-16 w-full items-center gap-6 px-4 md:grid md:grid-cols-[1fr_auto_1fr] md:px-8">
          <a href={href("/")} className="flex w-fit items-center gap-2 outline-focus-ring focus-visible:outline-2">
            <img src="/img/logo-emblem-72.webp" alt="" width={36} height={36} className="size-9" />
            <span className="font-display text-lg text-primary">PoE2 Filters</span>
          </a>
          <nav aria-label="Main" className="hidden items-center justify-center gap-1 md:flex">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                aria-current={active === n.base ? "page" : undefined}
                className={cx(
                  "rounded-md px-3 py-2 text-sm font-semibold outline-focus-ring transition focus-visible:outline-2",
                  active === n.base ? "p2-nav-active" : "text-tertiary hover:bg-secondary hover:text-secondary",
                )}
              >
                {n.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto hidden items-center justify-end gap-3 md:flex">
            <LangPicker className="hidden lg:flex" />
            {me ? <span className="text-sm text-tertiary">{t(UI.signedInAs)} <b className="text-secondary">{me.account_name}</b></span> : poeSync ? <a href="/oauth/start?flow=web" className="text-sm font-semibold text-tertiary hover:text-secondary">{t(UI.signIn)}</a> : null}
            <Button size="sm" href="/editor">{t(UI.getFilter)}</Button>
          </div>
          <button type="button" className="ml-auto rounded-md p-2 text-secondary outline-focus-ring focus-visible:outline-2 md:hidden" aria-controls="mobile-menu" aria-label={open ? t(UI.closeMenu) : t(UI.openMenu)} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <XClose className="size-5" /> : <Menu02 className="size-5" />}
          </button>
        </div>
        {open && (
          <nav id="mobile-menu" aria-label="Main menu" className="flex flex-col gap-1 border-t border-secondary px-4 py-3 md:hidden">
            {NAV.map((n) => <a key={n.href} href={n.href} aria-current={active === n.base ? "page" : undefined} className={cx("rounded-md px-3 py-2 text-md font-semibold outline-focus-ring hover:bg-secondary focus-visible:outline-2", active === n.base ? "bg-secondary text-primary" : "text-secondary")}>{n.label}</a>)}
            <LangPicker className="px-3 py-2" />
            <Button size="md" href="/editor" className="mt-2">{t(UI.getFilter)}</Button>
          </nav>
        )}
      </header>
      <main id="main" tabIndex={-1} className="flex-1 outline-none">{children}</main>
      <footer className="p2-rule-top relative bg-gradient-to-b from-transparent to-black/40">
        <div className="flex w-full flex-col items-center gap-3 px-4 py-8 text-center text-sm text-tertiary md:px-8">
          <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-5 gap-y-1 font-medium text-secondary">
            <a className="hover:text-primary" href={href("/guide")}>{t(UI.footer.guide)}</a>
            <a className="hover:text-primary" href="/about">{t(UI.footer.about)}</a>
            <a className="hover:text-primary" href="/privacy">{t(UI.footer.privacy)}</a>
            <a className="hover:text-primary" href="https://github.com/mohamedmoheyeldin/poe2filters.com/blob/main/docs/CODE_SIGNING.md">{t(UI.footer.signing)}</a>
            <a className="hover:text-primary" href="/terms">{t(UI.footer.terms)}</a>
            <a className="hover:text-primary" href="/contact">{t(UI.footer.contact)}</a>
            <a className="hover:text-primary" href="/changelog">{t(UI.footer.changelog)}</a>
            <a className="hover:text-primary" href={href("/report")}>{t(UI.footer.report)}</a>
            <a className="hover:text-primary" href="https://github.com/mohamedmoheyeldin/poe2filters.com">GitHub</a>
          </nav>
          <p>{t(UI.footer.made)} <a className="underline hover:text-secondary" href="/about#credits">{t(UI.footer.credits)}</a></p>
          <p><a className="hover:text-secondary" href="/licensing">{t(UI.footer.license)}</a></p>
          <p>{t(UI.footer.trademark)}</p>
          <LangPicker />
          <UpdatesLine />
        </div>
      </footer>
    </div>
  );
}

const day = (iso: string) => new Date(iso).toLocaleDateString(lang === "en" ? undefined : locale, { month: "short", day: "numeric", year: "numeric" });

/** "Beta V1 · Website updated Dec 7, 2026 · Desktop app updated Nov 30, 2026": small, in the footer of every page. */
function UpdatesLine() {
  const [u, setU] = useState<Updates | null>(null);
  useEffect(() => {
    void getUpdates().then(setU);
  }, []);
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-quaternary">
      <span className="p2-version">{SITE_VERSION}</span>
      {u?.site && <span aria-hidden className="text-brand-secondary">◆</span>}
      {u?.site && <a className="hover:text-secondary" href="https://github.com/mohamedmoheyeldin/poe2filters.com/commits/">{t(UI.footer.siteUpdated)} <time dateTime={u.site.updatedAt}>{day(u.site.updatedAt)}</time></a>}
      {u?.app && <span aria-hidden className="text-brand-secondary">◆</span>}
      {u?.app && <a className="hover:text-secondary" href={u.app.url}>{u.app.publishedAt ? <>{t(UI.footer.appUpdated)} <time dateTime={u.app.publishedAt}>{day(u.app.publishedAt)}</time></> : t(UI.footer.app)}</a>}
    </p>
  );
}

/** Warm sparks drifting up through the title band (decoration only; still for reduced motion). */
const EMBERS = [
  { x: "8%", d: "0s", s: "3px", dx: "24px", y: "70%" }, { x: "19%", d: "-3.1s", s: "2px", dx: "-12px", y: "35%" },
  { x: "33%", d: "-6.2s", s: "4px", dx: "30px", y: "80%" }, { x: "47%", d: "-1.7s", s: "2px", dx: "-20px", y: "25%" },
  { x: "61%", d: "-4.8s", s: "3px", dx: "16px", y: "55%" }, { x: "74%", d: "-7.4s", s: "2px", dx: "-26px", y: "20%" },
  { x: "86%", d: "-2.6s", s: "3px", dx: "18px", y: "65%" }, { x: "94%", d: "-5.5s", s: "2px", dx: "-10px", y: "40%" },
];
export function Embers() {
  return (
    <div className="p2-embers" aria-hidden>
      {EMBERS.map((e) => <span key={e.x} style={{ "--x": e.x, "--d": e.d, "--s": e.s, "--dx": e.dx, "--y": e.y } as React.CSSProperties} />)}
    </div>
  );
}

/**
 * The page title band (DESIGN-RULES "Text" and "Layout"): full width, lit from above with drifting
 * embers, everything centered: an optional gold kicker between two short rules, one gilded Cinzel h1
 * (36 to 48px), an 18px lead line, then the actions in a row under it. `back` is a small link above
 * the title; `children` sit under the lead (badges, meta lines).
 */
export function PageHeader({ title, lead, actions, kicker, back, children }: {
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  kicker?: string;
  back?: { href: string; label: string };
  children?: ReactNode;
}) {
  return (
    <header className="p2-stage w-full px-4 py-16 md:px-8 md:pt-20">
      <Embers />
      <div className="mx-auto flex max-w-4xl flex-col items-center gap-6 text-center">
        <div className="flex min-w-0 flex-col items-center gap-3">
          {back && <a href={back.href} className="text-sm text-tertiary outline-focus-ring hover:text-secondary focus-visible:outline-2">← {back.label}</a>}
          {kicker && <p className="story-kicker p2-ornament">{kicker}</p>}
          <h1 className="p2-stage-title font-display">{title}</h1>
          {lead && <p className="max-w-3xl text-md text-secondary">{lead}</p>}
          {children && <div className="flex flex-col items-center gap-3">{children}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center justify-center gap-3">{actions}</div>}
      </div>
    </header>
  );
}

/** A full-width section: a centered Cinzel h2 (24px) with its lead and actions, then its content. */
export function Section({ id, title, lead, actions, children, last, label }: {
  id?: string;
  title?: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  /** The last section on the page has no line under it. */
  last?: boolean;
  /** For a section without a visible heading. */
  label?: string;
}) {
  return (
    <section id={id} aria-label={label} className={cx("p2-section flex w-full scroll-mt-20 flex-col gap-4 px-4 py-12 md:px-8 md:py-16", last && "p2-section-last")}>
      {(title || lead || actions) && (
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex min-w-0 flex-col items-center gap-1">
            {title && <h2 className="p2-h2 font-display text-primary">{title}</h2>}
            {lead && <p className="max-w-3xl text-md text-tertiary">{lead}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center justify-center gap-3">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** A box: 12px corners, a 1px line-color border, on the surface color; optional Cinzel h3. */
export function Panel({ title, children, className, tone, role, label, align = "center" }: {
  title?: ReactNode;
  /** Centered by default (titles and short text sit in the middle of the box). Use "start" for forms and dense content. Lists, code, tables and form fields stay start-aligned either way. */
  align?: "center" | "start";
  children?: ReactNode;
  className?: string;
  /** A colored border for alerts and notices. */
  tone?: "brand" | "error" | "warning";
  role?: string;
  label?: string;
}) {
  const border = tone === "brand" ? "border-brand!" : tone === "error" ? "border-error!" : tone === "warning" ? "border-[var(--p2-warning)]!" : "";
  return (
    <div role={role} aria-label={label} className={cx("p2-plate flex flex-col gap-3 rounded-xl border bg-secondary p-5", align === "center" && "p2-center", border, className)}>
      {title && <h3 className="font-display text-lg text-primary">{title}</h3>}
      {children}
    </div>
  );
}

/** A question that opens: the same box as Panel, its title a centered Cinzel line with a chevron at the end. */
export function Disclosure({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <details className="p2-plate group rounded-xl border bg-secondary p-5">
      <summary className="grid cursor-pointer list-none grid-cols-[1.25rem_1fr_1.25rem] items-center gap-3 rounded-md font-display text-lg text-primary outline-focus-ring focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
        <span className="col-start-2 text-center">{title}</span>
        <ChevronDown className="size-5 shrink-0 text-tertiary transition group-open:rotate-180" aria-hidden />
      </summary>
      <div className="p2-center mt-3 flex flex-col gap-3 text-md text-secondary">{children}</div>
    </details>
  );
}

/** A grid of link cards (Panels): title, one line on what it is, an optional small tag. */
export function LinkCards({ items, columns = 3 }: { items: { href: string; title: ReactNode; text: ReactNode; tag?: ReactNode }[]; columns?: 2 | 3 }) {
  return (
    <ul className={cx("grid gap-4 md:grid-cols-2", columns === 3 && "xl:grid-cols-3")}>
      {items.map((it, i) => (
        <li key={i}>
          <a href={it.href} className="block h-full rounded-xl outline-focus-ring focus-visible:outline-2">
            <Panel title={it.title} className="p2-plate-link h-full">
              <p className="text-md text-tertiary">{it.text}</p>
              {it.tag && <p className="mt-auto text-sm text-quaternary">{it.tag}</p>}
            </Panel>
          </a>
        </li>
      ))}
    </ul>
  );
}
