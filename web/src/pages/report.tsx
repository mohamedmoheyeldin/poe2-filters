/**
 * /report: "Report a bug" and "Feedback & suggestions" (also /report?type=feedback).
 * Sends to POST /api/report (cloud/src/reports.ts). No account. Words: i18n/report.ts.
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/base/buttons/button";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { t } from "@/i18n";
import { REPORT } from "@/i18n/report";
import { getFeatures } from "@/lib/site-info";

const T = t(REPORT);
type Kind = "bug" | "filter" | "feedback";
const KINDS: Kind[] = ["bug", "filter", "feedback"];
const ISSUES = "https://github.com/mohamedmoheyeldin/poe2filters.com/issues/new/choose";

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void; remove: (id: string) => void };
  }
}

/** Cloudflare's robot check. Renders nothing when the site has no key for it. */
function RobotCheck({ siteKey, onToken, round }: { siteKey: string; onToken: (t: string | null) => void; round: number }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id: string | undefined;
    let gone = false;
    onToken(null);
    const show = () => {
      if (gone || !el.current || !window.turnstile) return;
      id = window.turnstile.render(el.current, { sitekey: siteKey, theme: "dark", callback: (tk: string) => onToken(tk), "expired-callback": () => onToken(null), "error-callback": () => onToken(null) });
    };
    if (window.turnstile) show();
    else {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.onload = show;
      document.head.appendChild(s);
    }
    return () => { gone = true; if (id && window.turnstile) window.turnstile.remove(id); };
  }, [siteKey, round]);
  return <div ref={el} />;
}

function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`rp-field${wide ? " rp-wide" : ""}`}>
      <span className="rp-label">{label}</span>
      {children}
      {hint && <span className="rp-hint">{hint}</span>}
    </label>
  );
}

export default function ReportPage() {
  const start = new URLSearchParams(location.search).get("type");
  const [kind, setKind] = useState<Kind>(KINDS.includes(start as Kind) ? (start as Kind) : "bug");
  const [v, setV] = useState<Record<string, string>>({ where: T.where[0] });
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [state, setState] = useState<{ kind: "idle" | "busy" } | { kind: "error"; message: string } | { kind: "done"; issue: string | null }>({ kind: "idle" });
  useEffect(() => { getFeatures().then((f) => setSiteKey(f.turnstileSiteKey)).catch(() => {}); }, []);
  const set = (k: string) => (e: { target: { value: string } }) => setV((old) => ({ ...old, [k]: e.target.value }));
  const text = (k: string, max: number, rows?: number) => rows
    ? <textarea className="rp-input" rows={rows} maxLength={max} value={v[k] ?? ""} onChange={set(k)} />
    : <input className="rp-input" maxLength={max} value={v[k] ?? ""} onChange={set(k)} />;
  const bug = kind !== "feedback";

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if ((v.title ?? "").trim().length < 8) return setState({ kind: "error", message: T.needTitle });
    if (!(v.happened ?? "").trim() && !(v.expected ?? "").trim() && !(v.steps ?? "").trim()) return setState({ kind: "error", message: T.needText });
    if (siteKey && !token) return setState({ kind: "error", message: T.needCheck });
    setState({ kind: "busy" });
    try {
      const res = await fetch("/api/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...v, kind, turnstile: token }) });
      const out = (await res.json().catch(() => null)) as { ok?: boolean; issue?: string | null; error?: { message?: string } } | null;
      if (res.ok && out?.ok) return setState({ kind: "done", issue: out.issue ?? null });
      setRound((n) => n + 1);
      setState({ kind: "error", message: out?.error?.message || T.failed });
    } catch {
      setRound((n) => n + 1);
      setState({ kind: "error", message: T.failed });
    }
  };

  return (
    <SiteShell active="/report">
      <PageHeader title={T.title} lead={T.lead} />
      <Section last>
        {state.kind === "done" ? (
          <Panel title={T.thanksTitle} className="mx-auto w-full max-w-3xl">
            <p className="text-md text-secondary" role="status">{T.thanks}</p>
            {state.issue && <p className="text-md text-secondary">{T.thanksIssue} <a className="underline hover:text-primary" href={state.issue}>{state.issue.replace("https://", "")}</a></p>}
            <div className="flex justify-center"><Button size="md" color="secondary" onClick={() => { setV({ where: T.where[0] }); setRound((n) => n + 1); setState({ kind: "idle" }); }}>{T.another}</Button></div>
          </Panel>
        ) : (
          <form className="rp-form p2-plate mx-auto w-full max-w-3xl rounded-xl border" onSubmit={send} noValidate>
            <fieldset className="rp-wide rp-kinds">
              <legend className="rp-label">{T.kindLabel}</legend>
              {KINDS.map((k) => (
                <label key={k} className={kind === k ? "on" : ""}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /> {T.kinds[k]}</label>
              ))}
            </fieldset>
            <Field label={T.whereLabel}>
              <select className="rp-input" value={v.where} onChange={set("where")}>{T.where.map((w) => <option key={w}>{w}</option>)}</select>
            </Field>
            <Field label={T.titleLabel} hint={T.titleHint} wide>{text("title", 120)}</Field>
            <Field label={bug ? T.happened : T.happenedFeedback} wide>{text("happened", 4000, 5)}</Field>
            {bug && <Field label={T.expected} wide>{text("expected", 2000, 3)}</Field>}
            {bug && <Field label={T.steps} wide>{text("steps", 3000, 3)}</Field>}
            {bug && (
              <>
                <div className="rp-wide rp-about"><b>{T.aboutTitle}</b><span className="rp-hint">{T.aboutHint}</span></div>
                <Field label={T.app}>{text("app", 40)}</Field>
                <Field label={T.data}>{text("data", 40)}</Field>
                <Field label={T.os}>{text("os", 60)}</Field>
                <Field label={T.game}>{text("game", 40)}</Field>
                <Field label={T.look}>{text("look", 120)}</Field>
                <Field label={T.cls}>{text("cls", 60)}</Field>
                <Field label={T.level}>{text("level", 20)}</Field>
                <Field label={T.settings} wide>{text("settings", 300)}</Field>
                <Field label={T.details} hint={T.detailsHint} wide>{text("details", 6000, 6)}</Field>
              </>
            )}
            <Field label={T.contact} hint={T.contactHint} wide>{text("contact", 120)}</Field>
            {/* Not for people: bots fill it in, and the server drops what does. */}
            <label className="rp-trap" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={v.website ?? ""} onChange={set("website")} /></label>
            <p className="rp-wide rp-hint">{T.screenshot}</p>
            {siteKey && <div className="rp-wide flex justify-center"><RobotCheck siteKey={siteKey} onToken={setToken} round={round} /></div>}
            <div className="rp-wide flex flex-col items-center gap-3">
              <Button size="lg" type="submit" isDisabled={state.kind === "busy"}>{state.kind === "busy" ? T.sending : T.send}</Button>
              <p className="rp-status" role="status" aria-live="polite">{state.kind === "error" ? state.message : ""}</p>
              <p className="rp-hint text-center">{T.privacy} <a className="underline hover:text-secondary" href="/privacy">Privacy</a> · <a className="underline hover:text-secondary" href={ISSUES}>{T.github}</a></p>
            </div>
          </form>
        )}
      </Section>
    </SiteShell>
  );
}
