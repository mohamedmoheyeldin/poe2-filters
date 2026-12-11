/**
 * /adaptive: "How Adaptive Filtering works" (Beta). The desktop app reads the game's local log,
 * knows the area, level, class and ascendancy, keeps one filter file fitted to them, and the
 * player clicks Reload. Words: i18n/adaptive.ts.
 *
 * The examples here are fixed samples written for this page. The page doesn't run the app's
 * engine or read its data, and it shows no numbers or tables of how the engine decides.
 *
 * Demo video: put the file at cloud/public/img/adaptive-demo.mp4 (and a poster image at
 * /img/adaptive-demo.webp), then set DEMO_VIDEO below to true. Until then the section is
 * not rendered at all. The video starts muted (a screen recording, no speech). If it ever gets
 * narration, add a <track kind="captions"> with the words.
 */
import { useState } from "react";
import { Bell01, Download01, Eye, File06, RefreshCcw01, Shield01, Sliders01, Stars02, TrendUp01, User01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { AdaptiveSteps, BetaTag } from "@/components/poe2/adaptive";
import { Disclosure, PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { href, t } from "@/i18n";
import { ADAPTIVE, EXAMPLE_STATUS } from "@/i18n/adaptive";
import { rich } from "@/i18n/rich";

const T = t(ADAPTIVE);
const DEMO_VIDEO = false;
const PART_ICONS = [TrendUp01, User01, Sliders01, Stars02, Shield01, Eye, Bell01];
const FLOW_ICONS = [File06, User01, Sliders01, RefreshCcw01];
const list = (items: string[]) => (
  <ul className="flex list-disc flex-col gap-2 pl-5 text-start text-md text-secondary marker:text-brand-secondary">{items.map((x) => <li key={x}>{rich(x)}</li>)}</ul>
);

/** The diagram: log, knowledge, filter, Reload. */
function Flow() {
  return (
    <ol className="ad-flow" aria-label={T.flowTitle}>
      {T.flow.map(([title, text], i) => {
        const Icon = FLOW_ICONS[i];
        return (
          <li key={title} className="ad-flow-step">
            <span className="ad-flow-mark" aria-hidden><Icon className="size-6" /></span>
            <h3 className="font-display text-lg text-primary">{title}</h3>
            <p className="text-sm text-secondary">{text}</p>
          </li>
        );
      })}
    </ol>
  );
}

/** Five moments: pick one, see the app's status line and its Why Hidden rows. */
function Examples() {
  const [at, setAt] = useState(0);
  const ex = T.examples[at];
  return (
    <div className="ad-examples">
      <div className="ad-examples-tabs" role="tablist" aria-label={T.examplesTitle}>
        {T.examples.map((e, i) => (
          <button key={e.title} type="button" role="tab" id={`ad-ex-tab-${i}`} aria-selected={i === at} aria-controls="ad-ex-panel" className={i === at ? "on" : ""} onClick={() => setAt(i)}>{e.title}</button>
        ))}
      </div>
      <div className="ad-examples-panel p2-plate rounded-xl border" role="tabpanel" id="ad-ex-panel" aria-labelledby={`ad-ex-tab-${at}`}>
        <p className="text-md text-secondary">{ex.text}</p>
        <p className="ad-label">{T.statusLabel}</p>
        <p className="ad-status">{EXAMPLE_STATUS[at]}</p>
        <p className="ad-label">{T.whyLabel}</p>
        <ul className="ad-why">{ex.why.map((w) => <li key={w}>{w}</li>)}</ul>
      </div>
    </div>
  );
}

export default function AdaptivePage() {
  const actions = (
    <div className="flex flex-wrap justify-center gap-3">
      <Button size="xl" iconLeading={Download01} href={href("/desktop") + "#download"}>{T.get}</Button>
      <Button size="xl" color="secondary" href="/filters">{T.pickFilter}</Button>
    </div>
  );
  return (
    <SiteShell active="/adaptive">
      <PageHeader kicker={T.pageKicker} title={<>{T.pageTitle} <BetaTag /></>} lead={T.pageLead} actions={actions} />

      <Section title={T.flowTitle}>
        <Flow />
      </Section>

      <Section id="rules" title={T.rulesTitle}>
        <ol className="ad-rules mx-auto w-full max-w-3xl">{T.rules.map((r) => <li key={r}>{rich(r)}</li>)}</ol>
        <div className="mx-auto w-full max-w-3xl" id="reload">
          <Disclosure title={T.whyReloadQ}><p className="pt-3 text-center text-md text-secondary">{T.whyReloadA}</p></Disclosure>
        </div>
      </Section>

      <Section id="parts" title={T.partsTitle} lead={T.partsLead}>
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {T.parts.map(([title, text], i) => {
            const Icon = PART_ICONS[i];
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

      <Section id="examples" title={T.examplesTitle} lead={T.examplesLead}>
        <Examples />
      </Section>

      {DEMO_VIDEO && (
        <Section id="demo" title={T.demoTitle}>
          <video className="mx-auto w-full max-w-3xl rounded-xl border" controls muted preload="none" poster="/img/adaptive-demo.webp" src="/img/adaptive-demo.mp4" />
        </Section>
      )}

      <Section id="how" title={T.stepsTitle}>
        <AdaptiveSteps />
      </Section>

      <Section id="valuables" title={T.valuablesTitle}>
        <Panel align="start" className="mx-auto w-full max-w-3xl">{list(T.valuables)}</Panel>
      </Section>

      <Section id="log" title={T.logTitle}>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel align="start">{list(T.log)}</Panel>
          <figure className="flex flex-col gap-2">
            <pre className="as-log" aria-label="Client.txt"><code>
              <span className="as-dim">2026/12/09 21:14:03 [DEBUG Client 4120] </span>Generating level <b>40</b> area "<b>G3_7</b>" with seed 1{"\n"}
              <span className="as-dim">2026/12/09 21:20:31 [INFO Client 4120] : </span>Kael (<b>Sorceress</b>) is now level <b>38</b>
            </code></pre>
            <figcaption className="text-center text-sm text-tertiary">{T.logCaption}</figcaption>
          </figure>
        </div>
      </Section>

      <Section id="alert" title={T.alertTitle}>
        <div className="grid items-center gap-4 lg:grid-cols-2">
          <div className="ad-alert" role="img" aria-label="Your filter was updated. Options → Game → Item Filter → reload it in game.">
            <img src="/img/logo-80.webp" width={40} height={40} alt="" />
            <div>
              <b>Your filter was updated</b>
              <span>Options → Game → Item Filter → Reload</span>
              <small>Early endgame: now Torch strictness</small>
            </div>
          </div>
          <Panel align="start">{list(T.alert)}</Panel>
        </div>
      </Section>

      <Section id="pc" title={T.pcTitle} lead={T.pc}>
        <Panel title={T.consoleTitle} align="start" className="mx-auto w-full max-w-3xl">
          {list(T.console)}
          <p className="pt-3 text-md text-primary">{T.consoleNote}</p>
          <div className="flex flex-wrap gap-3 pt-3">
            <Button size="md" color="secondary" href="/filters">{T.pickFilter}</Button>
            <Button size="md" color="tertiary" href={href("/guide")}>{t({ en: "Install guide", pt: "Guia de instalação", es: "Guía de instalación", de: "Installationsanleitung", ru: "Руководство по установке", ko: "설치 가이드" })}</Button>
          </div>
        </Panel>
      </Section>

      <Section id="questions" title={T.faqTitle}>
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
          {T.faq.map(([q, a]) => <Disclosure key={q} title={q}><p className="pt-3 text-center text-md text-secondary">{rich(a)}</p></Disclosure>)}
        </div>
      </Section>

      <Section id="beta" title={T.betaTitle} lead={T.beta}>
        <div className="flex flex-wrap justify-center gap-3">
          <Button size="lg" color="secondary" href={href("/report")}>{T.report}</Button>
          <Button size="lg" color="tertiary" href={href("/report") + "?type=feedback"}>{T.feedback}</Button>
        </div>
      </Section>

      <Section title={T.ctaTitle} lead={T.ctaLead} last>
        <p className="mx-auto max-w-3xl text-center text-sm text-tertiary">{T.needs}</p>
        {actions}
      </Section>
    </SiteShell>
  );
}
