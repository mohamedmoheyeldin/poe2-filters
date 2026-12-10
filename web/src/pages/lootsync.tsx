/**
 * /lootsync: the site's main feature on its own page. The desktop app keeps any filter up
 * to date and at the strictness that fits the character; the player presses reload once.
 * How it works, how it knows the level (the game's own log), how the file changes, why one
 * reload, and how it stays inside GGG's rules. Words: i18n/lootsync.ts and auto-switch.ts.
 */
import { Download01, File06, Globe01, RefreshCcw01, Stars02, User01 } from "@untitledui/icons";
import { STRICTNESS, STRICTNESS_NAMES } from "@shared/lists";
import { AUTO_LEVELS } from "@filter/mains";
import { Button } from "@/components/base/buttons/button";
import { AutoSteps } from "@/components/poe2/auto-switch";
import { Disclosure, PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { href, t } from "@/i18n";
import { AUTO_PAGE } from "@/i18n/lootsync";
import { AUTO_SWITCH } from "@/i18n/auto-switch";
import { AUTO_CLASS } from "@/i18n/lootsync-class";
import { rich } from "@/i18n/rich";

const T = t(AUTO_PAGE);
const S = t(AUTO_SWITCH);
const C = t(AUTO_CLASS);
const NAME = "LootSync";
const level = (i: number) => STRICTNESS_NAMES[STRICTNESS[i]];
const DOES_ICONS = [RefreshCcw01, Stars02, File06];
const CLASS_ICONS = [Stars02, Globe01, User01];
const list = (items: string[]) => (
  <ul className="flex list-disc flex-col gap-2 pl-5 text-start text-md text-secondary marker:text-brand-secondary">{items.map((x) => <li key={x}>{rich(x)}</li>)}</ul>
);

/** The campaign-to-maps track: one file, two strictnesses, a reload where it changes. */
function Track() {
  return (
    <div className="as-track" role="img" aria-label={`${T.campaign}: ${level(AUTO_LEVELS.campaign)}. ${T.maps}: ${level(AUTO_LEVELS.maps)}. ${T.reloadMark}.`}>
      <div className="as-leg">
        <span className="as-leg-name">{T.campaign}</span>
        <span className="as-leg-level">{level(AUTO_LEVELS.campaign)}</span>
        <span className="as-leg-note">{T.campaignNote}</span>
      </div>
      <div className="as-turn" aria-hidden>
        <span className="as-turn-mark"><RefreshCcw01 className="size-5" /></span>
        <span className="as-turn-text">{T.reloadMark}</span>
      </div>
      <div className="as-leg as-leg-maps">
        <span className="as-leg-name">{T.maps}</span>
        <span className="as-leg-level">{level(AUTO_LEVELS.maps)}</span>
        <span className="as-leg-note">{T.mapsNote}</span>
      </div>
    </div>
  );
}

/** The app's notification, as it reads (the app's own English words). */
function Notice() {
  return (
    <div className="as-toast" role="img" aria-label="The app's notification: Frostbound Strict is ready: press reload in game">
      <div className="as-toast-app"><img src="/img/logo-36.webp" width={18} height={18} alt="" /> PoE2 Filter</div>
      <b>Frostbound Strict is ready: press reload in game</b>
      <p>Your character reached maps (area level 65). Your "Frostbound Auto" filter now holds Frostbound Strict. Press the reload button next to it in Options &gt; Game &gt; Item Filter to use it now: the game doesn't reload filter files by itself.</p>
    </div>
  );
}

export default function AutoStrictnessPage() {
  return (
    <SiteShell active="/lootsync">
      <PageHeader
        kicker={T.kicker}
        title={NAME}
        lead={T.lead}
        actions={<div className="flex flex-wrap justify-center gap-3">
          <Button size="xl" iconLeading={Download01} href={href("/desktop") + "#download"}>{T.getApp}</Button>
          <Button size="xl" color="secondary" href="/filters">{T.pickFilter}</Button>
        </div>}
      />

      <Section title={T.doesTitle}>
        <ul className="grid gap-4 lg:grid-cols-3">
          {T.does.map(([title, text], i) => {
            const Icon = DOES_ICONS[i];
            return (
              <li key={title} className="p2-plate p2-center flex flex-col items-center gap-2 rounded-xl border p-6 text-center">
                <Icon className="size-7 text-fg-brand-primary" aria-hidden />
                <h3 className="font-display text-lg text-primary">{title}</h3>
                <p className="text-md text-secondary">{text}</p>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title={T.trackTitle} lead={T.trackLead}>
        <Track />
        <p className="mx-auto max-w-3xl text-center text-sm text-tertiary">{T.trackNote}</p>
      </Section>

      <Section id="how" title={S.stepsTitle} lead={T.stepsLead}>
        <AutoSteps />
      </Section>

      <Section id="level" title={T.knowsTitle}>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel align="start">{list(T.knows)}</Panel>
          <figure className="flex flex-col gap-2">
            <pre className="as-log" aria-label="Client.txt"><code>
              <span className="as-dim">2026/12/09 21:14:03 [DEBUG Client 4120] </span>Generating level <b>40</b> area "<b>G3_7</b>" with seed 1{"\n"}
              <span className="as-dim">2026/12/09 22:31:47 [DEBUG Client 4120] </span>Generating level <b>65</b> area "<b>MapCrypt</b>" with seed 1
            </code></pre>
            <figcaption className="text-center text-sm text-tertiary">{T.logCaption}</figcaption>
          </figure>
        </div>
      </Section>

      <Section id="class" title={C.title} lead={C.lead}>
        <ul className="grid gap-4 lg:grid-cols-3">
          {C.options.map(([title, text], i) => {
            const Icon = CLASS_ICONS[i];
            return (
              <li key={title} className="p2-plate p2-center flex flex-col items-center gap-2 rounded-xl border p-6 text-center">
                <Icon className="size-7 text-fg-brand-primary" aria-hidden />
                <h3 className="font-display text-lg text-primary">{title}</h3>
                <p className="text-md text-secondary">{text}</p>
              </li>
            );
          })}
        </ul>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel align="start">{list(C.notes)}</Panel>
          <figure className="flex flex-col gap-2">
            <pre className="as-log" aria-label="Client.txt"><code>
              <span className="as-dim">2026/12/09 19:54:31 [INFO Client 4120] : </span>Kael (<b>Sorceress</b>) is now level <b>2</b>
            </code></pre>
            <figcaption className="text-center text-sm text-tertiary">{C.logCaption}</figcaption>
          </figure>
        </div>
      </Section>

      <Section id="file" title={T.changesTitle}>
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel align="start">{list(T.changes)}</Panel>
          <Panel title={S.anyTitle} align="start">{list(S.any)}</Panel>
        </div>
      </Section>

      <Section id="reload" title={T.reloadTitle}>
        <div className="mx-auto flex max-w-3xl flex-col gap-3 text-center text-md text-secondary">
          {T.reload.map((p) => <p key={p}>{p}</p>)}
        </div>
      </Section>

      <Section title={T.noticeTitle} lead={T.noticeLead}>
        <Notice />
        <figure className="p2-plate mx-auto w-full max-w-3xl overflow-hidden rounded-xl border">
          <img src="/img/app/app-top.webp" srcSet="/img/app/app-top-800.webp 800w, /img/app/app-top.webp 1600w" sizes="(max-width: 900px) 100vw, 800px" width={1600} height={1152} loading="lazy" alt="The app's Filters page: the reload message at the top and the LootSync card showing the filter that fits now." className="block h-auto w-full" />
        </figure>
        <figure className="p2-plate mx-auto w-full max-w-3xl overflow-hidden rounded-xl border">
          <img src="/img/app/app-match.webp" srcSet="/img/app/app-match-800.webp 800w, /img/app/app-match.webp 1600w" sizes="(max-width: 900px) 100vw, 800px" width={1600} height={1152} loading="lazy" alt={S.shotAlt} className="block h-auto w-full" />
        </figure>
      </Section>

      <Section id="rules" title={S.safeTitle} lead={T.rulesLead}>
        <Panel align="start" className="mx-auto w-full max-w-3xl">{list([...S.safe, ...T.rulesExtra])}</Panel>
      </Section>

      <Section id="questions" title={T.faqTitle}>
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
          {[...T.faq.slice(0, 1), ...C.faq, ...T.faq.slice(1)].map(([q, a]) => <Disclosure key={q} title={q}><p className="pt-3 text-center text-md text-secondary">{rich(a)}</p></Disclosure>)}
        </div>
      </Section>

      <Section title={T.ctaTitle} lead={T.ctaLead} last>
        <p className="mx-auto max-w-3xl text-center text-sm text-tertiary">{S.needs}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button size="xl" iconLeading={Download01} href={href("/desktop") + "#download"}>{T.getApp}</Button>
          <Button size="xl" color="secondary" href="/filters">{T.pickFilter}</Button>
        </div>
      </Section>
    </SiteShell>
  );
}
