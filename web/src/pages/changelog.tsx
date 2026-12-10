/**
 * /changelog: everything that changed on the website, in the desktop app, in the filters and in
 * the Adaptive Filtering data, release by release, newest first. One source: docs/CHANGELOG.md
 * (through scripts/changelog.mjs). Each release has an anchor (#beta-v6) the app and the feed link to.
 * The feed is /changelog.xml.
 */
import { Rss01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { longDate } from "@shared/app-releases";
import { CHANGELOG, type ChangelogRelease } from "@shared/changelog-data";

export default function Changelog() {
  const [latest, ...older] = CHANGELOG;
  return (
    <SiteShell active="/changelog">
      <PageHeader
        kicker="Changelog"
        title="What's new"
        lead="Every release of the website, the desktop app, the filters and the Adaptive Filtering data, newest first."
        actions={<Button size="lg" color="secondary" iconLeading={Rss01} href="/changelog.xml">Follow the feed</Button>}
      />
      {latest && (
        <Section title={latest.name} lead={latest.summary}>
          <Release r={latest} current />
        </Section>
      )}
      {older.length > 0 && (
        <Section title="Earlier releases" last>
          <div className="flex flex-col gap-4">
            {older.map((r) => <Release key={r.id} r={r} title />)}
          </div>
        </Section>
      )}
    </SiteShell>
  );
}

function Release({ r, current, title }: { r: ChangelogRelease; current?: boolean; title?: boolean }) {
  return (
    <div id={r.id} className="mx-auto w-full max-w-3xl scroll-mt-24">
      <Panel title={title ? r.name : undefined}>
        <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-tertiary">
          {current && <span className="p2-version text-xs">Latest</span>}
          <time dateTime={r.date}>{longDate(r.date)}</time>
          <a className="underline hover:text-secondary" href={`#${r.id}`}>Link to this release</a>
        </p>
        {title && <p className="text-md text-secondary">{r.summary}</p>}
        {r.groups.map((g) => (
          <div key={g.name} className="flex flex-col gap-2">
            <h3 className="text-md font-semibold text-primary">{g.name}</h3>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-md text-secondary marker:text-brand-secondary">
              {g.items.map((i) => (
                <li key={i.text}>
                  {i.tags.map((t) => <span key={t} className="cl-tag">{t}</span>)}
                  {i.text}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {r.note && <p className="text-sm text-tertiary">{r.note}</p>}
      </Panel>
    </div>
  );
}
