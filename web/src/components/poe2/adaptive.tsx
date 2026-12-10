/**
 * Adaptive Filtering (Beta): the desktop app keeps any filter fitted to the character's level,
 * area and class. The headline feature on the home page (short) and /desktop (full: steps,
 * which filters, why it's safe). Words: i18n/adaptive.ts.
 */
import { Download01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Panel, Section } from "@/components/site-shell";
import { href, t } from "@/i18n";
import { ADAPTIVE } from "@/i18n/adaptive";
import { rich } from "@/i18n/rich";

const T = t(ADAPTIVE);
const bullets = (items: string[]) => items.map((x) => <li key={x}>{rich(x)}</li>);

/** The small "Beta" mark that goes next to the feature's name. */
export function BetaTag() {
  return <span className="ad-beta-tag">Beta</span>;
}

/** The four setup steps (also on /adaptive). */
export function AdaptiveSteps() {
  return (
    <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-label={T.stepsTitle}>
      {T.steps.map(([title, text], i) => (
        <li key={title} className="p2-plate p2-center flex flex-col gap-2 rounded-xl border p-5">
          <span className="flex items-center gap-3">
            <span className="grid size-8 shrink-0 rotate-45 place-items-center border border-brand bg-primary" aria-hidden><b className="-rotate-45 font-display text-sm text-brand-secondary">{i + 1}</b></span>
            <h3 className="font-display text-lg text-primary">{title}</h3>
          </span>
          <p className="text-md text-secondary">{rich(text)}</p>
        </li>
      ))}
    </ol>
  );
}

/** `full` (on /desktop) adds which filters it works with and why it's safe. */
export function AdaptiveSection({ full = false }: { full?: boolean }) {
  return (
    <Section id="adaptive" title={T.title} lead={T.lead}>
      <p className="story-kicker -order-1 text-center">{T.kicker}</p>
      <AdaptiveSteps />
      {full && (
        <figure className="p2-plate mx-auto w-full max-w-3xl overflow-hidden rounded-xl border">
          <img src="/img/app/app-match.webp" srcSet="/img/app/app-match-800.webp 800w, /img/app/app-match.webp 1600w" sizes="(max-width: 900px) 100vw, 800px" width={1600} height={1152} loading="lazy" alt={T.shotAlt} className="block h-auto w-full" />
        </figure>
      )}
      {full && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title={T.anyTitle}>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-md text-secondary marker:text-brand-secondary">{bullets(T.any)}</ul>
          </Panel>
          <Panel title={T.safeTitle}>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-md text-secondary marker:text-brand-secondary">{bullets(T.safe)}</ul>
          </Panel>
        </div>
      )}
      <p className="mx-auto max-w-3xl text-center text-sm text-tertiary">{T.whyClick} {T.needs}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button size="lg" iconLeading={Download01} href={full ? "#download" : href("/desktop") + "#download"}>{T.get}</Button>
        <Button size="lg" color="secondary" href={href("/adaptive")}>{T.more}</Button>
      </div>
    </Section>
  );
}
