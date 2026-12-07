/**
 * /desktop/whats-new: what changed in each release of the desktop app, newest first. The app's
 * "What's new in the app" button opens this page. Releases live in cloud/src/shared/app-releases.ts.
 */
import { Download01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { APP_RELEASES } from "@shared/app-releases";

export default function DesktopWhatsNew() {
  const [latest, ...older] = APP_RELEASES;
  return (
    <SiteShell active="/desktop">
      <PageHeader
        kicker="Desktop app"
        title="What's new in the app"
        lead="Every release of the PoE2 Filters desktop app and what changed in it, newest first. The app updates itself, so you usually have the latest one already."
        back={{ href: "/desktop", label: "Desktop app" }}
        actions={<Button size="lg" iconLeading={Download01} href="/desktop#download">Get the app</Button>}
      />
      <Section title={latest.name} lead={latest.summary}>
        <Release r={latest} current />
      </Section>
      {older.length > 0 && (
        <Section title="Earlier releases" last>
          <div className="flex flex-col gap-4">
            {older.map((r) => <Release key={r.build} r={r} title />)}
          </div>
        </Section>
      )}
    </SiteShell>
  );
}

function Release({ r, current, title }: { r: (typeof APP_RELEASES)[number]; current?: boolean; title?: boolean }) {
  return (
    <Panel title={title ? r.name : undefined} className="mx-auto w-full max-w-3xl">
      <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-tertiary">
        {current && <span className="p2-version text-xs">Latest</span>}
        <span>{r.date}</span>
        <span aria-hidden className="text-brand-secondary">◆</span>
        <span>Build {r.build}</span>
      </p>
      {title && <p className="text-md text-secondary">{r.summary}</p>}
      <ul className="flex list-disc flex-col gap-2 pl-5 text-md text-secondary marker:text-brand-secondary">
        {r.changes.map((c) => <li key={c}>{c}</li>)}
      </ul>
      {r.note && <p className="text-sm text-tertiary">{r.note}</p>}
    </Panel>
  );
}
