/**
 * /desktop: the desktop app's product page. What it does, how it keeps filters and itself up to
 * date, what it needs, and the downloads (Windows, macOS and Linux).
 * The screenshots are the real app UI (design/app-screenshots.cjs renders them).
 */
import { useEffect, useState, type ReactNode } from "react";
import { Bell01, CheckVerified01, Download01, Edit05, FolderCheck, Globe01, RefreshCcw01, ShieldTick } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Disclosure, PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { AdaptiveSection } from "@/components/poe2/adaptive";
import { Skeleton } from "@/components/poe2/states";
import { appDownloadHref, countAppDownload } from "@/lib/downloads";
import { getDownloadInfo, type DownloadInfo } from "@/lib/site-info";
import { APP_VERSION } from "@shared/version";
import { t } from "@/i18n";
import { DESKTOP } from "@/i18n/desktop";
import { rich } from "@/i18n/rich";


const RELEASES = "https://github.com/mohamedmoheyeldin/poe2filters.com/releases/latest";
const mb = (b?: number) => (b ? `${(b / 1048576).toFixed(1)} MB` : "");

const T = t(DESKTOP);
const FEATURE_ICONS = [FolderCheck, RefreshCcw01, Edit05, Bell01, CheckVerified01, Globe01];
const FEATURES: { icon: typeof Download01; title: string; text: ReactNode }[] = T.features.map(([title, text], i) => ({ icon: FEATURE_ICONS[i], title, text: rich(text) }));
const STEPS = T.steps.map(([title, text]) => ({ title, text: rich(text) }));
const bullets = (items: string[]) => items.map((x) => <li key={x}>{rich(x)}</li>);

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
        kicker={T.kicker}
        title={T.title}
        lead={T.lead}
        actions={
          dl ? (
            <>
              <Button size="xl" iconLeading={Download01} href="#download">{T.download}</Button>
              <p className="w-full text-sm text-tertiary">{APP_VERSION} · {T.meta} · <a className="underline hover:text-secondary" href="/desktop/whats-new">{T.whatsNew}</a></p>
            </>
          ) : dl === undefined ? (
            // Same height as the button and the line under it, so nothing below moves when they arrive.
            <>
              <Skeleton className="h-12 w-72 rounded-lg" label={T.loading} />
              <p className="invisible w-full text-sm" aria-hidden>&nbsp;</p>
            </>
          )
            : <Button size="xl" iconLeading={Download01} href="#download">{T.download}</Button>
        }
      />

      <Section label={t({ en: "The app", pt: "O app", es: "La app", de: "Die App", ru: "Приложение", ko: "앱" })}>
        <figure className="p2-plate mx-auto w-full max-w-3xl overflow-hidden rounded-xl border">
          <img src="/img/app/app-top.webp" srcSet="/img/app/app-top-800.webp 800w, /img/app/app-top.webp 1600w" sizes="(max-width: 900px) 100vw, 800px" width={1600} height={1152} alt={T.appAlt} className="block h-auto w-full" />
        </figure>
      </Section>

      <AdaptiveSection full />

      <Section title={T.doesTitle} lead={T.doesLead}>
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

      <Section title={T.setupTitle} lead={T.setupLead}>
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

      <Section title={T.howTitle} lead={T.howLead}>
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title={T.filtersTitle}>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-md text-secondary marker:text-brand-secondary">{bullets(T.filters)}</ul>
          </Panel>
          <Panel title={T.appTitle}>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-md text-secondary marker:text-brand-secondary">{bullets(T.app)}</ul>
          </Panel>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <figure className="flex flex-col gap-2">
            <img src="/img/app/app-updates.webp" srcSet="/img/app/app-updates-800.webp 800w, /img/app/app-updates.webp 1600w" sizes="(max-width: 900px) 100vw, 800px" width={1600} height={1152} loading="lazy" alt={T.updatesAlt} className="p2-plate block h-auto w-full rounded-xl border" />
            <figcaption className="text-center text-sm text-tertiary">{T.updatesCaption}</figcaption>
          </figure>
          <figure className="flex flex-col gap-2">
            <img src="/img/app/app-site.webp" srcSet="/img/app/app-site-800.webp 800w, /img/app/app-site.webp 1600w" sizes="(max-width: 900px) 100vw, 800px" width={1600} height={1152} loading="lazy" alt={T.siteAlt} className="p2-plate block h-auto w-full rounded-xl border" />
            <figcaption className="text-center text-sm text-tertiary">{T.siteCaption}</figcaption>
          </figure>
        </div>
      </Section>

      <Section id="download" title={T.dlTitle} lead={`${APP_VERSION}. ${T.dlLead(dl ? system : null)}`}>
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="Windows">
            <p className="text-md text-secondary">{T.win}</p>
            <div className="mt-auto flex flex-wrap gap-2">
              <DlButton dl={dl} kind="windows" label={T.installer} primary={!isLinux && !isMac} />
            </div>
          </Panel>
          <Panel title="Linux">
            <p className="text-md text-secondary">{T.linux}</p>
            <div className="mt-auto flex flex-wrap gap-2">
              <DlButton dl={dl} kind="linux-appimage" label="AppImage" primary={isLinux} />
              <DlButton dl={dl} kind="linux-deb" label=".deb" />
            </div>
          </Panel>
          <Panel title="macOS">
            <p className="text-md text-secondary">{T.mac}</p>
            <div className="mt-auto flex flex-wrap gap-2">
              <DlButton dl={dl} kind="mac" label={T.diskImage} primary={isMac} />
            </div>
          </Panel>
        </div>
        <p className="text-sm text-tertiary">{rich(T.console)}</p>
        <p className="text-sm text-tertiary">{rich(T.signing)}</p>
        {dl === null && <p className="text-md text-tertiary">{rich(T.noServer)}</p>}
      </Section>

      <Section title={T.goodTitle}>
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title={T.privateTitle}>
            <ShieldTick className="mx-auto size-5 text-brand-secondary" aria-hidden /><p className="text-md text-secondary">{T.privateText}</p>
          </Panel>
          <Panel title={T.openTitle}>
            <p className="text-md text-secondary">{rich(T.openText)}</p>
          </Panel>
        </div>
      </Section>

      <Section last title={T.qTitle}>
        <div className="flex flex-col gap-3">
          {T.faq.map(([q, a]) => <Disclosure key={q} title={q}><p>{rich(a, "")}</p></Disclosure>)}
        </div>
      </Section>
    </SiteShell>
  );
}

function DlButton({ dl, kind, label, primary }: { dl: DownloadInfo | null | undefined; kind: string; label: string; primary?: boolean }) {
  if (dl === undefined) return <Skeleton className="h-10 w-32 rounded-lg" label={T.loading} />;
  if (dl && !dl.files[kind]) return null;
  return (
    <Button size="md" color={primary ? "primary" : "secondary"} iconLeading={primary ? Download01 : undefined} href={dl ? appDownloadHref(dl, kind) : RELEASES} onPress={() => countAppDownload(dl, kind)}>
      {label}{dl ? <span className="font-normal opacity-75"> · {mb(dl.files[kind].size)}</span> : null}
    </Button>
  );
}
