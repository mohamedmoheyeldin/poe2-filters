/** A text page (contact, privacy, terms): the site's header and footer, stacked full-width boxes. */
import type { ReactNode } from "react";
import { PageHeader, SiteShell } from "@/components/site-shell";

export function DocPage({ title, lead, active, children }: { title: string; lead?: string; active?: string; children: ReactNode }) {
  return (
    <SiteShell active={active}>
      <div className="flex w-full flex-col gap-6 px-4 py-8 md:px-8">
        <PageHeader title={title} lead={lead} />
        {children}
      </div>
    </SiteShell>
  );
}

export function DocBox({ title, children, id }: { title?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="prose max-w-none rounded-xl border border-secondary bg-secondary p-6 prose-a:text-brand-secondary prose-headings:font-display prose-headings:font-normal">
      {title && <h2 className="mt-0 text-xl">{title}</h2>}
      {children}
    </section>
  );
}
