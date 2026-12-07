/** A text page (contact, privacy, terms): the site's header and footer, stacked full-width boxes. */
import type { ReactNode } from "react";
import { PageHeader, SiteShell } from "@/components/site-shell";

export function DocPage({ title, lead, active, children }: { title: string; lead?: string; active?: string; children: ReactNode }) {
  return (
    <SiteShell active={active}>
      <PageHeader title={title} lead={lead} />
      <div className="flex w-full flex-col gap-6 px-4 py-12 md:px-8">{children}</div>
    </SiteShell>
  );
}

export function DocBox({ title, children, id }: { title?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="prose max-w-none rounded-xl border border-secondary bg-secondary p-5 text-md text-secondary prose-p:text-md prose-li:text-md prose-strong:text-primary prose-a:text-brand-secondary prose-headings:font-display prose-headings:font-normal prose-headings:text-primary prose-h2:text-lg prose-h3:text-md">
      {title && <h2 className="mt-0 mb-3 text-lg">{title}</h2>}
      {children}
    </section>
  );
}
