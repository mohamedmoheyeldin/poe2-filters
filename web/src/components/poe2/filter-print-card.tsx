/**
 * A filter on one card: name, who made it, what it's for, a few labels, and the link to get it.
 * Used two ways (docs/design-system/print.md): on screen in the dark look, and on paper, where
 * the print styles in globals.css swap it to ink on white. The labels keep the filter's own
 * colours in both, because that is what the filter is.
 */
import type { Style } from "@filter/style";
import { ItemLabel } from "@/components/poe2/item-label";

export interface FilterPrintCardData {
  name: string;
  by: string;
  /** "Forked from …" or "From NeverSink"; always kept: credit travels with the filter. */
  credit?: string;
  tags: string[];
  labels: { text: string; look: Style }[];
  url: string;
}

export function FilterPrintCard({ f }: { f: FilterPrintCardData }) {
  return (
    <article className="p2-print-card flex max-w-xl flex-col gap-4 rounded-xl border border-secondary bg-secondary p-6" aria-label={`Filter card: ${f.name}`}>
      <header className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="story-kicker">PoE2 Filters</p>
          <h3 className="font-display text-xl text-primary">{f.name}</h3>
          <p className="text-sm text-tertiary">
            by <b className="text-secondary">{f.by}</b>
            {f.credit && <> · {f.credit}</>}
          </p>
        </div>
        <img src="/img/logo-emblem.png" alt="" width={48} height={48} className="size-12 shrink-0" />
      </header>
      <ul className="flex flex-wrap gap-2" aria-label="Tags">
        {f.tags.map((t) => (
          <li key={t} className="rounded-full border border-secondary px-2.5 py-0.5 text-xs text-secondary">{t}</li>
        ))}
      </ul>
      <div className="p2-print-labels p2-keep-colour flex flex-col items-start gap-1.5 rounded-lg bg-primary p-4">
        {f.labels.map((l) => <ItemLabel key={l.text} text={l.text} look={l.look} scale={0.8} />)}
      </div>
      <footer className="flex items-center justify-between gap-3 border-t border-secondary pt-3 text-sm text-tertiary">
        <span>Free, and kept up to date.</span>
        <span className="font-mono text-secondary">{f.url}</span>
      </footer>
    </article>
  );
}
