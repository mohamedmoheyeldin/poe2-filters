/**
 * The three states every list or loaded view designs (docs/design-system/web.md › States), in the
 * forged look: an empty state with a small drawn sigil, an error with plain words and a way out,
 * and skeletons with a slow gold sweep (still for reduced motion).
 */
import type { ReactNode } from "react";
import { cx } from "@/utils/cx";

/** Our own drawn mark for empty states: a rune ring with an ember at its heart. Decoration only. */
export function EmberSigil({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" className={cx("p2-sigil size-20", className)} aria-hidden>
      <defs>
        <radialGradient id="p2-sigil-core" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="var(--p2-ember)" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="var(--p2-ember-700)" stopOpacity="0.45" />
          <stop offset="1" stopColor="var(--p2-ember-700)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="p2-sigil-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--p2-brand-200)" />
          <stop offset="1" stopColor="var(--p2-brand-600)" />
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="30" fill="url(#p2-sigil-core)" className="p2-sigil-core" />
      <circle cx="48" cy="48" r="38" fill="none" stroke="url(#p2-sigil-gold)" strokeWidth="1.5" />
      <circle cx="48" cy="48" r="31" fill="none" stroke="var(--p2-brand-700)" strokeWidth="1" strokeDasharray="2 5" />
      <path d="M48 6 L52 14 L48 12 L44 14 Z M48 90 L52 82 L48 84 L44 82 Z M6 48 L14 44 L12 48 L14 52 Z M90 48 L82 44 L84 48 L82 52 Z" fill="var(--p2-brand-400)" />
      <path d="M48 32 L58 48 L48 64 L38 48 Z" fill="none" stroke="url(#p2-sigil-gold)" strokeWidth="1.5" />
      <circle cx="48" cy="48" r="3" fill="var(--p2-brand-100)" />
    </svg>
  );
}

/** Nothing here yet: say what would be here, why it's empty, and one way forward. */
export function EmptyPanel({ title, children, actions, className }: { title: ReactNode; children?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cx("p2-plate flex flex-col items-center gap-3 rounded-xl border bg-secondary px-6 py-10 text-center", className)}>
      <EmberSigil />
      <h3 className="font-display text-xl text-primary">{title}</h3>
      {children && <div className="max-w-xl text-md text-tertiary">{children}</div>}
      {actions && <div className="mt-2 flex flex-wrap justify-center gap-3">{actions}</div>}
    </div>
  );
}

/** Something failed: what happened in plain words, whether anything was lost, and what to do. */
export function ErrorPanel({ title = "That didn't load", children, actions }: { title?: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div role="alert" className="p2-plate flex gap-4 rounded-xl border border-[var(--p2-error)]! bg-secondary p-5">
      <span className="grid size-10 shrink-0 place-items-center rounded-full border border-[var(--p2-error)] text-lg text-[var(--p2-error-text)]" aria-hidden>✗</span>
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="font-display text-lg text-primary">{title}</h3>
        {children && <div className="text-md text-secondary">{children}</div>}
        {actions && <div className="mt-1 flex flex-wrap gap-3">{actions}</div>}
      </div>
    </div>
  );
}

/** A placeholder in the shape of what's coming. */
export function Skeleton({ className, label }: { className?: string; label?: string }) {
  return <div className={cx("p2-skeleton rounded-xl", className)} role={label ? "status" : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}
