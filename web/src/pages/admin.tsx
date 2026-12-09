/**
 * /admin: filter sources (pause, run now, history, add a URL source), the reports queue and a few
 * numbers. Only for testers listed in ADMIN_TESTERS; others get a pointer to /beta?next=/admin.
 */
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { PageHeader, SiteShell } from "@/components/site-shell";
import { api, ApiError } from "@/lib/api";

interface Source {
  id: string; name: string; author: string; type: string; location: string; variants: string; interval_hours: number;
  license: string; credit: string; permission: string; allow_forks: number; status: "active" | "paused" | "failed";
  last_checked_at: number | null; last_version: string | null; last_error: string | null;
}
interface Unbuilt { id: string; name: string; status: string; base_version: string | null; gaveUp: boolean }
interface Overview { admin: string; stats: Record<string, number>; sources: Source[]; unbuilt?: Unbuilt[] }
interface Report { id: number; filter_id: string; filter_name: string | null; filter_status: string | null; reason: string; note: string; created_at: number; open_for_filter: number }
interface Import { at: number; result: string; version: string | null; detail: string | null }

const when = (t: number | null) => (t ? new Date(t * 1000).toLocaleString() : "never");
const STAT_NAMES: Record<string, string> = {
  filters: "Community filters", attention: "Need their author's attention", versions: "Versions stored", downloads_today: "Downloads today",
  ratings: "Ratings", open_reports: "Open reports", publishers: "Publishers", hidden: "Hidden filters", accounts: "Signed-in accounts (parked)",
  unbuilt: "Not rebuilt for the latest release",
};
const box = "flex flex-col gap-4 rounded-xl bg-primary p-5 ring-1 ring-secondary";
const STATUS_TINT: Record<string, string> = { active: "text-success-primary", paused: "text-warning-primary", failed: "text-error-primary" };

function SourceRow({ s, reload }: { s: Source; reload: () => void }) {
  const [hist, setHist] = useState<Import[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg(done); reload(); if (hist) setHist(null); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  const showHist = async () => setHist(hist ? null : (await api<{ imports: Import[] }>(`/api/admin/sources/${s.id}/imports`)).imports);
  return (
    <section className={box}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg text-primary">{s.name} <span className={`text-sm font-medium ${STATUS_TINT[s.status]}`}>· {s.status}</span></h3>
          <p className="text-sm text-tertiary">by {s.author} · {s.type} · <span className="break-all">{s.location}</span></p>
          <p className="text-sm text-tertiary">Checked {when(s.last_checked_at)}{s.last_version ? ` · version ${s.last_version}` : ""}{s.type === "url" ? ` · every ${s.interval_hours} h` : " · every 30 min"}</p>
          {s.last_error && <p className="text-sm text-error-primary">Last error: {s.last_error}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" color="secondary" isDisabled={busy} onClick={() => act(() => api(`/api/admin/sources/${s.id}/run`, { method: "POST" }), "Check started")}>Check now</Button>
          <Button size="sm" color="secondary" isDisabled={busy} onClick={() => act(() => api(`/api/admin/sources/${s.id}`, { method: "PATCH", body: { status: s.status === "paused" ? "active" : "paused" } }), s.status === "paused" ? "Resumed" : "Paused")}>
            {s.status === "paused" ? "Resume" : "Pause"}
          </Button>
          <Button size="sm" color="secondary" onClick={showHist}>{hist ? "Hide history" : "History"}</Button>
          {s.id !== "neversink" && (
            <Button size="sm" color="primary-destructive" isDisabled={busy} onClick={() => confirm(`Delete the source “${s.name}”?`) && act(() => api(`/api/admin/sources/${s.id}`, { method: "DELETE" }), "Deleted")}>Delete</Button>
          )}
        </div>
      </div>
      <dl className="grid gap-x-6 gap-y-1 text-sm md:grid-cols-[max-content_1fr]">
        <dt className="text-tertiary">Credit shown</dt><dd className="text-secondary">{s.credit}</dd>
        <dt className="text-tertiary">Permission</dt><dd className="text-secondary">{s.permission}</dd>
        {s.license && <><dt className="text-tertiary">License</dt><dd className="text-secondary">{s.license}</dd></>}
        {s.variants && <><dt className="text-tertiary">Imports</dt><dd className="text-secondary">{s.variants}</dd></>}
      </dl>
      {msg && <p role="status" className="text-sm text-secondary">{msg}</p>}
      {hist && (hist.length ? (
        <table className="w-full text-left text-sm">
          <thead className="text-tertiary"><tr><th className="py-1">When</th><th>Result</th><th>Version</th><th>Detail</th></tr></thead>
          <tbody>{hist.map((h, i) => (
            <tr key={i} className="border-t border-secondary"><td className="py-1">{when(h.at)}</td><td className={h.result === "failed" ? "text-error-primary" : ""}>{h.result}</td><td>{h.version ?? ""}</td><td className="text-tertiary">{h.detail ?? ""}</td></tr>
          ))}</tbody>
        </table>
      ) : <p className="text-sm text-tertiary">No imports logged yet.</p>)}
    </section>
  );
}

function AddSource({ reload }: { reload: () => void }) {
  const empty = { name: "", author: "", location: "", interval_hours: "4", license: "", credit: "", permission: "" };
  const [f, setF] = useState(empty);
  const [msg, setMsg] = useState<string | null>(null);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const add = async () => {
    setMsg(null);
    try {
      await api("/api/admin/sources", { method: "POST", body: { ...f, interval_hours: Number(f.interval_hours) } });
      setF(empty); setMsg("Added. Use “Check now” to import it the first time."); reload();
    } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <section className={box}>
      <h3 className="font-display text-lg text-primary">Add a source</h3>
      <p className="text-sm text-tertiary">A .filter file at an https address, checked on its own schedule. Only add filters whose author allows it, and say how in “Permission”.</p>
      <div className="grid gap-4 md:grid-cols-2">
        <Input label="Name" value={f.name} onChange={(v) => set({ name: v })} isRequired />
        <Input label="Author" value={f.author} onChange={(v) => set({ author: v })} isRequired />
        <Input label="File address (https)" value={f.location} onChange={(v) => set({ location: v })} isRequired />
        <Input label="Check every (hours, 1-24)" value={f.interval_hours} onChange={(v) => set({ interval_hours: v.replace(/\D/g, "") })} />
        <Input label="License" value={f.license} onChange={(v) => set({ license: v })} />
        <Input label="Credit shown on filters built from it" value={f.credit} onChange={(v) => set({ credit: v })} isRequired />
      </div>
      <TextArea label="Permission (license or the author's OK, and where)" value={f.permission} onChange={(v) => set({ permission: v })} rows={2} isRequired />
      <div className="flex items-center gap-3"><Button onClick={add}>Add source</Button>{msg && <span role="status" className="text-sm text-secondary">{msg}</span>}</div>
    </section>
  );
}

/** Filters the background queue hasn't rebuilt for NeverSink's latest release (the cron retries them). */
function Unbuilt({ list, reload }: { list: Unbuilt[]; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!list.length) return null;
  const retry = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ queued: number }>("/api/admin/rebuild", { method: "POST", body: {} });
      setMsg(`Queued ${r.queued} to build again.`);
      reload();
    } catch (e) { setMsg((e as ApiError).message); }
    setBusy(false);
  };
  return (
    <section className={box}>
      <h3 className="font-display text-lg text-primary">Filters waiting to be rebuilt</h3>
      <p className="text-sm text-tertiary">Not on NeverSink's latest release yet. Right after a release this is normal while the queue works; the site tries again every 30 minutes and gives up after 3 hours.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" color="secondary" isDisabled={busy} onClick={retry}>Try all again now</Button>
        {msg && <span className="text-sm text-secondary">{msg}</span>}
      </div>
      {list.map((f) => (
        <div key={f.id} className="flex flex-wrap items-center gap-3 border-t border-secondary pt-3 text-sm">
          <span className="font-medium text-primary">{f.name}</span>
          <span className="text-tertiary">{f.id} · {f.base_version ? `on ${f.base_version}` : "never built"}</span>
          {f.gaveUp && <span className="font-semibold text-error-primary">Gave up</span>}
        </div>
      ))}
    </section>
  );
}

function Reports() {
  const [list, setList] = useState<Report[] | null>(null);
  const load = useCallback(() => { api<{ reports: Report[] }>("/api/admin/reports?status=open").then((r) => setList(r.reports)).catch(() => setList([])); }, []);
  useEffect(load, [load]);
  const act = async (id: number, action: "dismiss" | "hide" | "remove") => {
    if (action === "remove" && !confirm("Take this filter down? Every open report about it is closed too.")) return;
    await api(`/api/admin/reports/${id}`, { method: "POST", body: { action } });
    load();
  };
  return (
    <section className={box}>
      <h3 className="font-display text-lg text-primary">Open reports</h3>
      {!list ? <p className="text-sm text-tertiary">Loading…</p> : !list.length ? <p className="text-sm text-tertiary">Nothing reported.</p> : list.map((r) => (
        <div key={r.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-secondary pt-3">
          <div>
            <a className="font-medium text-brand-secondary underline" href={`/f/${r.filter_id}`}>{r.filter_name ?? r.filter_id}</a>
            <span className="text-sm text-tertiary"> · {r.reason} · {when(r.created_at)}{r.open_for_filter > 1 ? ` · ${r.open_for_filter} open reports` : ""}{r.filter_status === "removed" ? " · already removed" : ""}</span>
            {r.note && <p className="text-sm text-secondary">“{r.note}”</p>}
          </div>
          <div className="flex gap-2">
            <Button size="sm" color="secondary" onClick={() => act(r.id, "dismiss")}>Dismiss</Button>
            <Button size="sm" color="secondary" onClick={() => act(r.id, "hide")}>Hide</Button>
            <Button size="sm" color="primary-destructive" onClick={() => act(r.id, "remove")}>Take down</Button>
          </div>
        </div>
      ))}
    </section>
  );
}

interface ClientErr { hash: string; app: string; message: string; stack: string; source: string; page: string; browser: string; count: number; first_seen: number; last_seen: number }

/** Errors players hit in their browser (the friendly error screen and the editor send them). */
function ClientErrors() {
  const [list, setList] = useState<ClientErr[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => { api<{ errors: ClientErr[] }>("/api/admin/client-errors").then((r) => setList(r.errors)).catch(() => setList([])); }, []);
  useEffect(load, [load]);
  const clearAll = async () => {
    if (!confirm("Clear the whole list? New errors are added again as players hit them.")) return;
    await api("/api/admin/client-errors", { method: "DELETE" });
    load();
  };
  return (
    <section className={box}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-lg text-primary">Errors players hit</h3>
        {!!list?.length && <Button size="sm" color="secondary" onClick={clearAll}>Clear list</Button>}
      </div>
      {!list ? <p className="text-sm text-tertiary">Loading…</p> : !list.length ? <p className="text-sm text-tertiary">No errors logged.</p> : list.map((e) => (
        <div key={e.hash} className="flex flex-col gap-1 border-t border-secondary pt-3">
          <button type="button" className="text-left font-medium text-primary hover:underline" onClick={() => setOpen(open === e.hash ? null : e.hash)}>{e.message}</button>
          <span className="text-sm text-tertiary">{e.app === "editor" ? "Editor" : "Site"} · {e.page || "?"} · {e.count}× · last {when(e.last_seen)} · {e.browser}{e.source ? ` · ${e.source}` : ""}</span>
          {open === e.hash && e.stack && <pre className="max-h-64 overflow-auto rounded-lg bg-primary p-3 text-xs text-secondary">{e.stack}</pre>}
        </div>
      ))}
    </section>
  );
}

interface ModFilter { id: string; name: string; status: string; version: string; downloads: number; updated_at: number; author: string; author_tag: string | null; open_reports: number }

/** Every published filter, newest first: hide one (reversible) or show it again. */
function Moderation() {
  const [q, setQ] = useState("");
  const [onlyHidden, setOnlyHidden] = useState(false);
  const [list, setList] = useState<ModFilter[] | null>(null);
  const load = useCallback(() => {
    api<{ filters: ModFilter[] }>(`/api/admin/filters?q=${encodeURIComponent(q)}${onlyHidden ? "&status=hidden" : ""}`).then((r) => setList(r.filters)).catch(() => setList([]));
  }, [q, onlyHidden]);
  useEffect(load, [load]);
  const setStatus = async (id: string, status: "hidden" | "live") => {
    await api(`/api/admin/filters/${id}`, { method: "POST", body: { status } });
    load();
  };
  return (
    <section className={box}>
      <h3 className="font-display text-lg text-primary">Published filters</h3>
      <p className="text-sm text-tertiary">Hidden filters disappear from lists, pages and downloads until shown again. Their author can still see them in their own list.</p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-72"><Input label="Search name, author or id" value={q} onChange={setQ} /></div>
        <Button size="sm" color={onlyHidden ? "primary" : "secondary"} onClick={() => setOnlyHidden(!onlyHidden)}>{onlyHidden ? "Showing hidden only" : "Show hidden only"}</Button>
      </div>
      {!list ? <p className="text-sm text-tertiary">Loading…</p> : !list.length ? <p className="text-sm text-tertiary">No filters.</p> : list.map((f) => (
        <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-secondary pt-3">
          <div>
            <a className="font-medium text-brand-secondary underline" href={`/f/${f.id}`}>{f.name}</a>
            <span className="text-sm text-tertiary"> · {f.author}{f.author_tag ? ` #${f.author_tag}` : ""} · v{f.version} · {f.downloads} downloads · {when(f.updated_at)}{f.open_reports ? ` · ${f.open_reports} open reports` : ""}</span>
            {f.status === "hidden" && <span className="ml-2 text-sm font-semibold text-warning-primary">Hidden</span>}
          </div>
          {f.status === "hidden"
            ? <Button size="sm" color="secondary" onClick={() => setStatus(f.id, "live")}>Show again</Button>
            : <Button size="sm" color="secondary" onClick={() => setStatus(f.id, "hidden")}>Hide</Button>}
        </div>
      ))}
    </section>
  );
}

export default function Admin() {
  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const load = useCallback(() => { api<Overview>("/api/admin/overview").then(setData).catch((e: ApiError) => setErr(e)); }, []);
  useEffect(load, [load]);
  return (
    <SiteShell active="/admin">
      <PageHeader title="Admin" lead={data ? `Signed in as ${data.admin}. Filter sources, reports and numbers.` : "Filter sources, reports and numbers."} />
      <div className="flex w-full flex-col gap-6 px-4 py-12 md:px-8">
        {err && (err.status === 403
          ? <section className={box}><p className="text-secondary">This page is for admins. Enter your tester code first.</p><div><Button href="/beta?next=/admin">Enter tester code</Button></div></section>
          : <p role="alert" className="text-sm text-error-primary">{err.message}</p>)}
        {data && (
          <>
            <section className={box}>
              <h3 className="font-display text-lg text-primary">Numbers</h3>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-7">
                {Object.entries(data.stats).map(([k, v]) => (
                  <div key={k}><div className="text-display-xs font-semibold text-primary">{v}</div><div className="text-sm text-tertiary">{STAT_NAMES[k] ?? k}</div></div>
                ))}
              </div>
            </section>
            <Unbuilt list={data.unbuilt ?? []} reload={load} />
            <Reports />
            <ClientErrors />
            <Moderation />
            {data.sources.map((s) => <SourceRow key={s.id} s={s} reload={load} />)}
            <AddSource reload={load} />
          </>
        )}
      </div>
    </SiteShell>
  );
}
