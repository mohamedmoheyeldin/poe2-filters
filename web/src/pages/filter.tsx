/** /f/<id>: a community filter: preview, what it changes, credit, versions, download, rate, report, fork. */
import { useEffect, useMemo, useState } from "react";
import { Download01, FolderCheck, GitBranch01 } from "@untitledui/icons";
import { filterFileName, folderSupported, saveToGameFolder } from "@/lib/game-folder";
import { PricesNote } from "@/components/poe2/prices-note";
import { PURPOSES, STRICTNESS_NAMES, type Strictness } from "@shared/lists";
import type { DiffLine } from "@shared/manifest";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { DiffView, RatingStars, ReportButton, SourceBadge } from "@/components/poe2/community";
import { type PreviewItem } from "@/components/poe2/loot-preview";
import { FilterPreview, StageChoice, stageArea, useDrop } from "@/components/poe2/preview-panel";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { PublisherName } from "@/components/poe2/publisher";
import { FilterUpdates, policyLine, type UpdatesPart } from "@/components/poe2/filter-updates";
import { api, apiText, ApiError } from "@/lib/api";
import { previewFromText } from "@/lib/preview";
import { isOriginalLook, templateById, type LookOptions } from "@filter/template";

interface Detail extends Omit<UpdatesPart, "versions"> {
  versions: UpdatesPart["versions"];
  id: string;
  slug: string;
  kind: string;
  source?: "community" | "neversink" | "poe2filters";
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

/** The strictness part of a base key ("3-STRICT|NORMAL" -> "Strict"). */
const levelName = (key: string) => {
  const m = /^\d+-([A-Z-]+)\|/.exec(key);
  return m ? m[1].toLowerCase().replace(/(^|-)(\w)/g, (_x, d, c) => `${d ? " " : ""}${c.toUpperCase()}`) : "";
};

/** The poe2filters.com look a filter is drawn with, or null for NeverSink's look (or no recipe). */
const lookOf = (recipe: unknown) => {
  const look = (recipe as { look?: LookOptions } | null)?.look;
  return recipe && isOriginalLook(look) ? templateById(look?.id) ?? null : null;
};

export default function FilterPage() {
  const id = decodeURIComponent(location.pathname.split("/")[2] ?? "");
  const [f, setF] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [textErr, setTextErr] = useState(false);
  const [stage, setStage] = useState("endgame");
  const area = stageArea(stage);
  const [rateMsg, setRateMsg] = useState<string | null>(null);
  const [rule, setRule] = useState<PreviewItem | null>(null);
  const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const reload = () => api<Detail>(`/api/filters/${encodeURIComponent(id)}`).then(setF).catch(() => {});
  useEffect(() => {
    api<Detail>(`/api/filters/${encodeURIComponent(id)}`)
      .then((d) => {
        setF(d);
        document.title = `${d.name} - PoE2 Filters - Path of Exile 2 Custom Loot Filter Generator`;
        // The page still works when only the file can't be read: the preview says so.
        apiText(`/api/filters/${d.id}/text`).then(setText).catch(() => setTextErr(true));
      })
      .catch((e: Error) => setErr(e.message));
  }, [id]);

  const drop = useDrop();
  const preview: PreviewItem[] = useMemo(() => (text ? previewFromText(text, area, drop.drop) : []), [text, area, drop.drop]);

  if (err) {
    return (
      <SiteShell active="/filters">
        <PageHeader back={{ href: "/filters", label: "All filters" }} title="Filter not found" lead={err} actions={<Button size="lg" href="/filters">Browse filters</Button>} />
      </SiteShell>
    );
  }

  if (!f) {
    return (
      <SiteShell active="/filters">
        <div className="flex w-full flex-col gap-4 px-4 py-12 md:px-8" aria-busy>
          <div className="h-40 animate-pulse rounded-xl bg-secondary" />
          <div className="h-96 animate-pulse rounded-xl bg-secondary" />
        </div>
      </SiteShell>
    );
  }

  const kindName = f.source === "neversink" ? "NeverSink's filter" : f.source === "poe2filters" ? "Custom filter by poe2filters.com" : f.kind === "skin" ? "Community skin" : f.kind === "module" ? "Community module" : "Community filter";
  const isNeverSink = f.source === "neversink";
  // Drawn with one of our own looks: the look is ours, the item tiers are NeverSink's.
  const look = isNeverSink ? null : lookOf(f.recipe);
  const compareWith = look ? `${look.name} ${levelName(f.baseKey)}`.trim() : baseName(f.baseKey);
  return (
    <SiteShell active="/filters">
      <PageHeader
        back={{ href: "/filters", label: "All filters" }}
        kicker={kindName}
        title={f.name}
        lead={
          <>
            {isNeverSink ? <>by <a className="underline" href="https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2">NeverSink</a> · version {f.version} · straight from NeverSink's repository</> : <>
            by <PublisherName p={{ id: f.authorId, displayName: f.author, tag: f.authorTag, avatar: f.authorAvatar, verified: f.authorVerified }} size={24} /> · version {f.version} · {look ? <>{look.name} look · item tiers from {baseName(f.baseKey)}</> : <>based on {baseName(f.baseKey)}</>}</>}
            {f.forkOf && <> · forked from <a className="underline" href={`/f/${f.forkOf.id}`}>{f.forkOf.name}</a></>}
            {f.latestBy && f.latestBy.id !== f.authorId && <> · latest version by <PublisherName p={f.latestBy} size={20} /></>}
            {!isNeverSink && f.source !== "poe2filters" && <> · <a className="underline" href="#updates">{policyLine(f.updatePolicy)}</a>{f.contributors.length > 0 && <>, {f.contributors.length} contributor{f.contributors.length === 1 ? "" : "s"}</>}</>}
          </>
        }
        actions={
          <>
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="lg" iconLeading={Download01} href={`/download/filter/${f.id}`} color={folderSupported() ? "secondary" : "primary"}>Download</Button>
              {folderSupported() && (
                <Button size="lg" iconLeading={FolderCheck} isDisabled={saving} onClick={async () => {
                  setSaving(true);
                  setSaveMsg(null);
                  try {
                    // The download route also counts the download, once per person per day.
                    const res = await fetch(`/download/filter/${f.id}`, { credentials: "same-origin" });
                    if (!res.ok) throw new Error("The filter file didn't load. Try again in a minute.");
                    const file = filterFileName(f.name);
                    const folder = await saveToGameFolder(file, await res.text());
                    setSaveMsg({ ok: true, text: `Saved ${file} in ${folder}. In the game, type /itemfilter ${file.replace(/\.filter$/, "")} in chat, or pick it under Options › Game › Item Filter and press reload.` });
                  } catch (e) {
                    if ((e as Error).name !== "AbortError") setSaveMsg({ ok: false, text: (e as Error).message || "Couldn't save the file" });
                  } finally {
                    setSaving(false);
                  }
                }}>Save to game folder</Button>
              )}
              {(f.canUpdate === "direct" || f.canUpdate === "suggest") && <Button size="lg" color="secondary" href={`/editor#update=${f.id}`}>{f.canUpdate === "direct" ? "Update this filter" : "Suggest an update"}</Button>}
              <Button size="lg" color="secondary" iconLeading={GitBranch01} href={`/editor#fork=${f.id}`}>{f.kind === "module" ? "Add to my filter" : isNeverSink ? "Customize it" : "Fork and customize"}</Button>
            </div>
            {saveMsg && <p role="status" className={`w-full text-sm ${saveMsg.ok ? "text-success-primary" : "text-error-primary"}`}>{saveMsg.text}</p>}
            {!isNeverSink && !!f.recipe && <PricesNote className="w-full text-sm text-tertiary" economy={(f.recipe as { economy?: string }).economy} priceRules={(f.recipe as { priceRules?: unknown }).priceRules} fileText={text} daily={f.source === "poe2filters"} />}
            <p className="w-full text-sm text-tertiary">{f.downloads.toLocaleString()} downloads · updated {new Date(f.updatedAt * 1000).toLocaleDateString()}</p>
            <p className="w-full text-sm text-tertiary">On PlayStation or Xbox? <a className="underline hover:text-secondary" href="/console">Use it on console</a></p>
          </>
        }
      >
        <div className="flex flex-wrap gap-1.5">
          <SourceBadge source={f.source} />
          {f.kind === "skin" && <Badge color="purple">Skin</Badge>}
          {f.kind === "module" && <Badge color="purple">Module</Badge>}
          {f.updatePolicy !== "owner" && <Badge color="success">Community-updated</Badge>}
          {(f.ascendancies.length ? f.ascendancies : f.classes).map((c) => <Badge key={c} color="brand">{c === "Any" ? "All classes" : c}</Badge>)}
          {f.purpose.map((p) => <Badge key={p} color="gray">{PURPOSES[p] ?? p}</Badge>)}
          <Badge color="gray">{STRICTNESS_NAMES[f.strictness as Strictness] ?? f.strictness}</Badge>
          <Badge color="gray">PoE2 {f.gameVersion}</Badge>
          {f.buildTags.map((t) => <Badge key={t} color="gray">#{t}</Badge>)}
        </div>
      </PageHeader>

      {f.owned && f.attention && (
        <Section label="Needs your attention">
          <Panel tone="warning" role="alert">
            <p className="text-md text-secondary"><b className="text-primary">Needs your attention:</b> {f.attention} <a className="underline" href={`/editor#fork=${f.id}`}>Open it in the editor</a></p>
          </Panel>
        </Section>
      )}

      <Section
        title="How it looks"
        lead="Loot from one area, through this exact filter. Hover a label to see which rule shows it, click to hear its alert, hold Alt to see what the filter hides."
      >
        {textErr ? (
          <Panel tone="warning" role="alert"><p className="text-md text-secondary">The preview couldn't load this filter's file right now. Download still works; try the preview again in a minute.</p></Panel>
        ) : (
          <FilterPreview items={preview} isLoading={!text} onRule={setRule} drop={drop} controls={<StageChoice value={stage} onChange={setStage} />} />
        )}
        {rule && (
          <Panel align="start" role="region" label={`Rule for ${rule.text}`}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-md text-secondary"><b className="text-primary">{rule.text}</b>: {rule.info?.rule}</p>
              <Button size="md" color="tertiary" onClick={() => setRule(null)}>Close</Button>
            </div>
            <pre className="max-h-64 overflow-auto rounded-md bg-primary p-3 font-mono text-xs text-secondary">{rule.ruleText ?? "No rule matched this item: the game shows it plainly."}</pre>
          </Panel>
        )}
      </Section>

      {isNeverSink ? (
        <Section title="About this filter" lead="NeverSink's own filter, unchanged. Every other filter on this site is built on one of these.">
          <p className="mx-auto max-w-3xl text-center text-md text-secondary">{f.description}</p>
        </Section>
      ) : (
        <Section title="What it changes" lead={look ? `Its look, and everything it does differently from poe2filters.com's ${compareWith} filter.` : `Everything this filter does differently from ${compareWith}.`}>
          <p className="mx-auto max-w-3xl text-center text-md text-secondary">{f.description}</p>
          <Panel><DiffView lines={f.diffSummary} base={compareWith} limit={12} /></Panel>
        </Section>
      )}

      <Section last={isNeverSink} title="Ratings" lead="What players think of it.">
        <Panel title="Rating">
          <RatingStars value={f.rating} count={f.ratingCount} />
          {f.owned ? (
            <p className="text-md text-tertiary">You can't rate your own filter.</p>
          ) : (
            <div className="flex flex-col gap-1">
              <p className="text-md text-secondary">Your rating</p>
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
              {rateMsg && <p className="text-md text-tertiary" role="status">{rateMsg}</p>}
              <p className="text-sm text-tertiary">No account needed. Rate again any time to change your stars.</p>
            </div>
          )}
        </Panel>
        {f.owned && (
          <Panel title="Your filter">
            <p className="text-md text-tertiary">To publish a new version, open it in the editor, change it, and press Publish.</p>
            <div className="flex flex-wrap gap-2">
              <Button size="md" color="secondary" href={`/editor#fork=${f.id}`}>Open in the editor</Button>
              <Button size="md" color="secondary" onClick={async () => {
                if (!confirm("Remove this filter from the site? People who downloaded it keep their copy.")) return;
                try { await api(`/api/filters/${f.id}`, { method: "DELETE" }); location.href = "/publisher"; } catch (e) { alert((e as ApiError).message); }
              }}>Remove from the site</Button>
            </div>
          </Panel>
        )}
        {!f.owned && <div><ReportButton onReport={async (reason, note) => { await api(`/api/filters/${f.id}/report`, { method: "POST", body: { reason, note } }); }} /></div>}
        <p className="text-sm text-tertiary">{creditLine(f, look?.name ?? null)}</p>
      </Section>

      {!isNeverSink && <FilterUpdates f={f} onChange={reload} />}
    </SiteShell>
  );
}

/** Who made what, stated plainly. NeverSink is credited for exactly what comes from him. */
function creditLine(f: Detail, look: string | null): string {
  if (f.source === "neversink") return "Made by NeverSink and listed here unchanged. All credit goes to NeverSink.";
  if (look) {
    const who = f.source === "poe2filters" ? "This filter and its" : "Its";
    return `${who} ${look} look (colours, label sizes, beams, map icons, sounds and file layout) are poe2filters.com's own. Which items show, and their tiers, come from NeverSink's filter, used under the MIT licence.`;
  }
  if (/^\d+-/.test(f.baseKey)) return `Original filter by NeverSink, customized by ${f.author} with poe2filters.com. All credit for the original filter goes to NeverSink.`;
  return "";
}
