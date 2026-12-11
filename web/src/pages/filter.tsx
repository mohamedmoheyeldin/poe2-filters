/** /f/<id>: one of the site's filters: preview, what it changes, credit, versions, download, customize. */
import { useEffect, useMemo, useState } from "react";
import { Download01, FolderCheck, GitBranch01 } from "@untitledui/icons";
import { filterFileName, folderSupported, saveToGameFolder } from "@/lib/game-folder";
import { PURPOSES, STRICTNESS, STRICTNESS_LABELS, STRICTNESS_NAMES, type Strictness } from "@shared/lists";
import type { DiffLine } from "@shared/manifest";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { DiffView, SourceBadge } from "@/components/poe2/community";
import { type PreviewItem } from "@/components/poe2/loot-preview";
import { FilterPreview, StageChoice, stageArea, useDrop } from "@/components/poe2/preview-panel";
import { PageHeader, Panel, Section, SiteShell } from "@/components/site-shell";
import { RelatedFilterLinks } from "@/components/poe2/filter-directory";
import { InstallWithApp } from "@/components/poe2/install-with-app";
import { appInstallLink, canInstallWithApp } from "@shared/app-link";
import { api, apiText } from "@/lib/api";
import { downloadFilter, filterText } from "@/lib/downloads";
import { previewFromText } from "@/lib/preview";
import { isOriginalLook, templateById, type LookOptions } from "@filter/template";

interface Version { version: string; changelog: string; created_at: number; changes: DiffLine[] }
interface Detail {
  id: string;
  slug: string;
  kind: string;
  source?: "community" | "poe2filters";
  name: string;
  description: string;
  author: string;
  classes: string[];
  ascendancies: string[];
  purpose: string[];
  buildTags: string[];
  strictness: string;
  gameVersion: string;
  baseKey: string;
  version: string;
  downloads: number;
  diffSummary: DiffLine[];
  recipe: unknown;
  versions: Version[];
  createdAt: number;
  updatedAt: number;
}

const baseName = (key: string) => {
  const m = /^(\d+)-([A-Z-]+)\|(\w+)$/.exec(key);
  if (!m) return "its own rules";
  return `poe2filters.com's ${levelName(key)} filter`;
};

/** The strictness part of a base key ("3-STRICT|NORMAL" -> "Torch"). */
const levelName = (key: string) => {
  const m = /^(\d+)-[A-Z-]+\|/.exec(key);
  return m ? STRICTNESS_NAMES[STRICTNESS[Number(m[1])]] ?? "" : "";
};

/** The poe2filters.com look a filter is drawn with, or null (no recipe). */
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
  const [rule, setRule] = useState<PreviewItem | null>(null);
  const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<Detail>(`/api/filters/${encodeURIComponent(id)}`)
      .then((d) => {
        setF(d);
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
        <PageHeader back={{ href: "/filters", label: "All filters" }} title="This filter isn't here any more"
          lead={`${err}. Players' filters were taken off the site when sharing ended; every filter here is now made and kept up to date by poe2filters.com. Pick one from the full collection, or make your own in the editor.`}
          actions={<div className="flex flex-wrap justify-center gap-3"><Button size="lg" href="/filters">Browse filters</Button><Button size="lg" color="secondary" href="/editor">Make your own</Button></div>} />
      </SiteShell>
    );
  }

  if (!f) {
    return (
      <SiteShell active="/filters">
        <div className="flex min-h-screen w-full flex-col gap-4 px-4 py-12 md:px-8" aria-busy>
          <div className="h-40 animate-pulse rounded-xl bg-secondary" />
          <div className="h-96 animate-pulse rounded-xl bg-secondary" />
        </div>
      </SiteShell>
    );
  }

  const kindName = "Made by poe2filters.com";
  const look = lookOf(f.recipe);
  const compareWith = look ? `${look.name} ${levelName(f.baseKey)}`.trim() : baseName(f.baseKey);
  return (
    <SiteShell active="/filters">
      <PageHeader
        back={{ href: "/filters", label: "All filters" }}
        kicker={kindName}
        title={f.name}
        lead={
          <>
            Version {f.version} · {look ? <>{look.name} look · {levelName(f.baseKey)} strictness</> : <>based on {baseName(f.baseKey)}</>}
          </>
        }
        actions={
          <>
            <div className="flex flex-wrap justify-center gap-2">
              <InstallWithApp link={() => appInstallLink({ filter: f.id })} disabled={saving} />
              <Button size="lg" iconLeading={Download01} isDisabled={saving} color={folderSupported() || canInstallWithApp() ? "secondary" : "primary"} onClick={async () => {
                setSaveMsg(null);
                try { await downloadFilter(f.id, f.name); } catch (e) { setSaveMsg({ ok: false, text: (e as Error).message }); }
              }}>Download</Button>
              {folderSupported() && (
                <Button size="lg" iconLeading={FolderCheck} isDisabled={saving} color={canInstallWithApp() ? "secondary" : "primary"} onClick={async () => {
                  setSaving(true);
                  setSaveMsg(null);
                  try {
                    // The download route also counts the download, once per person per day.
                    const text = await filterText(f.id);
                    const file = filterFileName(f.name);
                    const folder = await saveToGameFolder(file, text);
                    setSaveMsg({ ok: true, text: `Saved ${file} in ${folder}. In the game, type /itemfilter ${file.replace(/\.filter$/, "")} in chat, or pick it under Options › Game › Item Filter and press reload.` });
                  } catch (e) {
                    if ((e as Error).name !== "AbortError") setSaveMsg({ ok: false, text: (e as Error).message || "Couldn't save the file" });
                  } finally {
                    setSaving(false);
                  }
                }}>Save to game folder</Button>
              )}
              <Button size="lg" color="secondary" iconLeading={GitBranch01} href={`/editor#fork=${f.id}`}>Customize in the editor</Button>
            </div>
            {saveMsg && <p role="status" className={`w-full text-sm ${saveMsg.ok ? "text-success-primary" : "text-error-primary"}`}>{saveMsg.text}</p>}
            <p className="w-full text-sm text-tertiary">Updated {new Date(f.updatedAt * 1000).toLocaleDateString()}</p>
            <p className="w-full text-sm text-tertiary">On PlayStation or Xbox? <a className="underline hover:text-secondary" href="/console">Use it on console</a></p>
          </>
        }
      >
        <div className="flex flex-wrap gap-1.5">
          <SourceBadge source={f.source} />
          {(f.ascendancies.length ? f.ascendancies : f.classes).map((c) => <Badge key={c} color="brand">{c === "Any" ? "All classes" : c}</Badge>)}
          {f.purpose.map((p) => <Badge key={p} color="gray">{PURPOSES[p] ?? p}</Badge>)}
          <Badge color="gray">{STRICTNESS_LABELS[f.strictness as Strictness] ?? f.strictness}</Badge>
          <Badge color="gray">PoE2 {f.gameVersion}</Badge>
          {f.buildTags.map((t) => <Badge key={t} color="gray">#{t}</Badge>)}
        </div>
      </PageHeader>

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

        <Section title="What it changes" lead={look ? `Its look, and everything it does differently from poe2filters.com's ${compareWith} filter.` : `Everything this filter does differently from ${compareWith}.`}>
          <p className="mx-auto max-w-3xl text-center text-md text-secondary">{f.description}</p>
          <Panel><DiffView lines={f.diffSummary} base={compareWith} limit={12} /></Panel>
          <RelatedFilterLinks id={f.id} />
          <p className="text-center text-sm text-tertiary">{creditLine(look?.name ?? null)}</p>
        </Section>

      <Section last id="updates" title="Version history" lead="I do my best to keep every filter up to date: each new version is rebuilt on the newest item tiers, with its look, sounds and rules applied again.">
        <Panel>
          {f.versions.length === 0 ? <p className="text-md text-tertiary">No versions yet.</p> : (
            <ol className="flex flex-col divide-y divide-secondary">
              {f.versions.slice(0, 12).map((v) => (
                <li key={v.version} className="flex flex-col gap-1 py-3">
                  <p className="text-md text-primary"><b>Version {v.version}</b> <span className="text-tertiary">· {new Date(v.created_at * 1000).toLocaleDateString()}</span></p>
                  {v.changelog && <p className="text-md text-secondary">{v.changelog}</p>}
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </Section>
    </SiteShell>
  );
}

/** Who made what, stated plainly. */
function creditLine(look: string | null): string {
  return look
    ? `This filter and its ${look} look (colors, label sizes, beams, map icons, sounds and file layout) are poe2filters.com's own. So are its item tiers and rules. License: CC BY 4.0. Credit poe2filters.com by Mohamed Moheyeldin; the notice stays in the file.`
    : "";
}
