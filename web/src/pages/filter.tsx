/** /f/<id>: a community filter: preview, what it changes, credit, versions, download, rate, report, fork. */
import { useEffect, useMemo, useState } from "react";
import { Download01, GitBranch01 } from "@untitledui/icons";
import { PURPOSES, STRICTNESS_NAMES, type Strictness } from "@shared/lists";
import type { DiffLine } from "@shared/manifest";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { Slider } from "@/components/base/slider/slider";
import { DiffView, RatingStars, ReportButton } from "@/components/poe2/community";
import { LootPreview, type PreviewItem } from "@/components/poe2/loot-preview";
import { SiteShell } from "@/components/site-shell";
import { PublisherName } from "@/components/poe2/publisher";
import { api, apiText, ApiError } from "@/lib/api";
import { previewFromText } from "@/lib/preview";

interface Detail {
  id: string;
  slug: string;
  kind: string;
  name: string;
  description: string;
  author: string;
  authorTag: string | null;
  authorAvatar: string | null;
  authorId: string | null;
  authorVerified: boolean;
  classes: string[];
  ascendancies: string[];
  purpose: string[];
  buildTags: string[];
  strictness: string;
  gameVersion: string;
  baseKey: string;
  version: string;
  downloads: number;
  rating: number | null;
  ratingCount: number;
  myRating: number | null;
  diffSummary: DiffLine[];
  versions: { version: string; changelog: string; created_at: number }[];
  forkOf: { id: string; name: string } | null;
  owned: boolean;
  attention: string | null;
  recipe: unknown;
  createdAt: number;
  updatedAt: number;
}

const baseName = (key: string) => {
  const m = /^(\d+)-([A-Z-]+)\|(\w+)$/.exec(key);
  if (!m) return "its own rules";
  const lvl = m[2].toLowerCase().replace(/(^|-)(\w)/g, (_x, d, c) => `${d ? "-" : ""}${c.toUpperCase()}`);
  return `NeverSink ${m[1]} ${lvl}${m[3] === "NORMAL" ? "" : ` (${m[3].charAt(0)}${m[3].slice(1).toLowerCase()})`}`;
};

export default function FilterPage() {
  const id = decodeURIComponent(location.pathname.split("/")[2] ?? "");
  const [f, setF] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [area, setArea] = useState(80);
  const [bg, setBg] = useState("cave");
  const [rateMsg, setRateMsg] = useState<string | null>(null);
  const [rule, setRule] = useState<PreviewItem | null>(null);

  useEffect(() => {
    api<Detail>(`/api/filters/${encodeURIComponent(id)}`)
      .then((d) => {
        setF(d);
        document.title = `${d.name} - PoE2 Filters - Path of Exile 2 Custom Loot Filter Generator`;
        return apiText(`/api/filters/${d.id}/text`).then(setText);
      })
      .catch((e: Error) => setErr(e.message));
  }, [id]);

  const preview: PreviewItem[] = useMemo(() => (text ? previewFromText(text, area) : []), [text, area]);

  if (err) {
    return (
      <SiteShell active="/filters">
        <div className="mx-auto max-w-xl px-6 py-24 text-center">
          <h1 className="font-display text-display-xs text-primary">Filter not found</h1>
          <p className="mt-2 text-tertiary">{err}</p>
          <Button className="mt-6" href="/filters">Browse filters</Button>
        </div>
      </SiteShell>
    );
  }

  return (
    <SiteShell active="/filters">
      <div className="flex w-full flex-col gap-8 px-4 py-8 md:px-8" aria-busy={!f}>
        {!f ? (
          <div className="h-40 animate-pulse rounded-xl bg-secondary" />
        ) : (
          <>
            <div className="flex flex-col gap-4 border-b border-secondary pb-6 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex flex-col gap-2">
                <a href="/filters" className="text-sm text-tertiary hover:text-secondary">← Community filters</a>
                <h1 className="font-display text-display-sm text-primary">{f.name}</h1>
                <p className="text-md text-tertiary">
                  by <PublisherName p={{ id: f.authorId, displayName: f.author, tag: f.authorTag, avatar: f.authorAvatar, verified: f.authorVerified }} size={24} /> · version {f.version} · based on {baseName(f.baseKey)}
                  {f.forkOf && <> · forked from <a className="underline" href={`/f/${f.forkOf.id}`}>{f.forkOf.name}</a></>}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {f.kind === "skin" && <Badge color="purple">Skin</Badge>}
                  {f.kind === "module" && <Badge color="purple">Module</Badge>}
                  {(f.ascendancies.length ? f.ascendancies : f.classes).map((c) => <Badge key={c} color="brand">{c === "Any" ? "All classes" : c}</Badge>)}
                  {f.purpose.map((p) => <Badge key={p} color="gray">{PURPOSES[p] ?? p}</Badge>)}
                  <Badge color="gray">{STRICTNESS_NAMES[f.strictness as Strictness] ?? f.strictness}</Badge>
                  <Badge color="gray">PoE2 {f.gameVersion}</Badge>
                  {f.buildTags.map((t) => <Badge key={t} color="gray">#{t}</Badge>)}
                </div>
              </div>
              <div className="flex flex-col gap-3 lg:items-end">
                <div className="flex flex-wrap gap-2">
                  <Button size="lg" iconLeading={Download01} href={`/download/filter/${f.id}`}>Download</Button>
                  <Button size="lg" color="secondary" iconLeading={GitBranch01} href={`/editor#fork=${f.id}`}>{f.kind === "module" ? "Add to my filter" : "Fork and customize"}</Button>
                </div>
                <p className="text-sm text-tertiary">{f.downloads.toLocaleString()} downloads · updated {new Date(f.updatedAt * 1000).toLocaleDateString()}</p>
              </div>
            </div>

            {f.owned && f.attention && (
              <div role="alert" className="rounded-lg border border-warning bg-secondary p-4 text-sm text-secondary">
                <b className="text-primary">Needs your attention:</b> {f.attention} <a className="underline" href={`/editor#fork=${f.id}`}>Open it in the editor</a>
              </div>
            )}

            <section className="flex flex-col gap-3" aria-label="Preview">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl text-primary">How it looks</h2>
                  <p className="text-sm text-tertiary">Sample drops run through this exact filter. Click a label to hear its sound (approximate).</p>
                </div>
                <div className="w-56"><Slider aria-label="Area level" minValue={1} maxValue={100} value={area} onChange={(v) => setArea(Array.isArray(v) ? v[0] : v)} labelPosition="bottom" labelFormatter={(v) => `Area level ${v}`} /></div>
              </div>
              <LootPreview items={preview} isLoading={!text} background={bg} onBackgroundChange={setBg} onRule={setRule} />
              {rule && (
                <div className="flex flex-col gap-2 rounded-xl border border-secondary bg-secondary p-4" role="region" aria-label={`Rule for ${rule.text}`}>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm text-secondary"><b className="text-primary">{rule.text}</b>: {rule.info?.rule}</p>
                    <Button size="sm" color="tertiary" onClick={() => setRule(null)}>Close</Button>
                  </div>
                  <pre className="max-h-64 overflow-auto rounded-md bg-primary p-3 font-mono text-xs text-secondary">{rule.ruleText ?? "No rule matched this item: the game shows it plainly."}</pre>
                </div>
              )}
            </section>

            <div className="flex flex-col gap-8">
              <section className="flex flex-col gap-3">
                <h2 className="font-display text-xl text-primary">What it changes</h2>
                <p className="text-md text-secondary">{f.description}</p>
                <div className="rounded-xl border border-secondary bg-secondary p-4"><DiffView lines={f.diffSummary} base={baseName(f.baseKey)} limit={12} /></div>
              </section>
              <div className="flex flex-col gap-6">
                <section className="rounded-xl border border-secondary bg-secondary p-4">
                  <h2 className="text-md font-semibold text-primary">Rating</h2>
                  <div className="mt-2"><RatingStars value={f.rating} count={f.ratingCount} /></div>
                  {f.owned ? (
                    <p className="mt-2 text-sm text-tertiary">You can't rate your own filter.</p>
                  ) : (
                    <div className="mt-3 flex flex-col gap-1">
                      <p className="text-sm text-tertiary">Your rating</p>
                      <RatingStars
                        value={f.myRating}
                        onRate={async (n) => {
                          try {
                            const r = await api<{ rating: number; ratingCount: number; myRating: number }>(`/api/filters/${f.id}/rate`, { method: "POST", body: { stars: n } });
                            setF({ ...f, rating: r.rating, ratingCount: r.ratingCount, myRating: r.myRating });
                            setRateMsg("Thanks for rating!");
                          } catch (e) {
                            setRateMsg((e as ApiError).message);
                          }
                        }}
                      />
                      {rateMsg && <p className="text-sm text-tertiary" role="status">{rateMsg}</p>}
                      <p className="text-xs text-tertiary">No account needed. Rate again any time to change your stars.</p>
                    </div>
                  )}
                </section>
                <section className="rounded-xl border border-secondary bg-secondary p-4">
                  <h2 className="text-md font-semibold text-primary">Versions</h2>
                  <ol className="mt-2 flex flex-col gap-2">
                    {f.versions.map((v) => (
                      <li key={v.version} className="text-sm">
                        <span className="font-semibold text-secondary">{v.version}</span> <span className="text-tertiary">· {new Date(v.created_at * 1000).toLocaleDateString()}</span>
                        {v.changelog && <p className="text-tertiary">{v.changelog}</p>}
                      </li>
                    ))}
                  </ol>
                </section>
                {f.owned && (
                  <section className="flex flex-col gap-2 rounded-xl border border-secondary bg-secondary p-4">
                    <h2 className="text-md font-semibold text-primary">Your filter</h2>
                    <p className="text-sm text-tertiary">To publish a new version, open it in the editor, change it, and press Publish.</p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" color="secondary" href={`/editor#fork=${f.id}`}>Open in the editor</Button>
                      <Button size="sm" color="secondary" onClick={async () => {
                        if (!confirm("Remove this filter from the site? People who downloaded it keep their copy.")) return;
                        try { await api(`/api/filters/${f.id}`, { method: "DELETE" }); location.href = "/publisher"; } catch (e) { alert((e as ApiError).message); }
                      }}>Remove from the site</Button>
                    </div>
                  </section>
                )}
                {!f.owned && <ReportButton onReport={async (reason, note) => { await api(`/api/filters/${f.id}/report`, { method: "POST", body: { reason, note } }); }} />}
                <p className="text-xs text-tertiary">Built on NeverSink's filter. All credit for the base goes to NeverSink.</p>
              </div>
            </div>
          </>
        )}
      </div>
    </SiteShell>
  );
}
