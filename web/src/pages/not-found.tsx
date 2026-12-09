/** Any unknown address: the site's header and footer, a plain "not found" and the places people usually want. */
import { Button } from "@/components/base/buttons/button";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { href, t } from "@/i18n";
import { UI } from "@/i18n/ui";

export default function NotFound() {
  return (
    <SiteShell>
      <PageHeader kicker="404" title={t(UI.notFound.title)}
        lead={t(UI.notFound.lead)}
        actions={<Button size="lg" href={href("/")}>{t(UI.notFound.home)}</Button>} />
      <Section last title={t(UI.notFound.next)}>
        <div className="grid gap-4 md:grid-cols-3">
          {UI.notFound.places.map(([path, title, text]) => (
            <a key={path} href={path} className="rounded-xl outline-focus-ring focus-visible:outline-2">
              <Panel title={t(title)} className="h-full transition hover:border-primary">
                <p className="text-md text-tertiary">{t(text)}</p>
              </Panel>
            </a>
          ))}
        </div>
      </Section>
    </SiteShell>
  );
}
