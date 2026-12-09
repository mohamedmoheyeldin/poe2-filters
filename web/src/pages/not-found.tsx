/** Any unknown address: the site's header and footer, a plain "not found" and the places people usually want. */
import { Button } from "@/components/base/buttons/button";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";

const PLACES: [string, string, string][] = [
  ["/filters", "Find a filter", "Every NeverSink filter, the site's own filters and filters shared by players."],
  ["/editor", "Make your own", "Start from NeverSink's filter and change what you want."],
  ["/charts", "Top lists", "The filters players download and rate most."],
];

export default function NotFound() {
  return (
    <SiteShell>
      <PageHeader kicker="404" title="Page not found"
        lead="This page doesn't exist, or it moved. If you followed a link to a filter, its author may have taken it down."
        actions={<Button size="lg" href="/">Go to the home page</Button>} />
      <Section last title="Where to next">
        <div className="grid gap-4 md:grid-cols-3">
          {PLACES.map(([href, title, text]) => (
            <a key={href} href={href} className="rounded-xl outline-focus-ring focus-visible:outline-2">
              <Panel title={title} className="h-full transition hover:border-primary">
                <p className="text-md text-tertiary">{text}</p>
              </Panel>
            </a>
          ))}
        </div>
      </Section>
    </SiteShell>
  );
}
