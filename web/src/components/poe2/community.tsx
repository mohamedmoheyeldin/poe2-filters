/** FilterCard, DiffView and the source badge: the pieces of the filter list and filter pages. */
import { useState } from "react";
import { Download01, Eye } from "@untitledui/icons";
import type { DiffLine } from "@shared/manifest";
import { PURPOSES, STRICTNESS_LABELS, type Strictness } from "@shared/lists";
import type { Style } from "@filter/style";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { DEFAULT_FORM, formWords, lookFor, soundPackById, templateById, type Group, type Rank } from "@filter/template";
import { libraryById } from "@filter/sound-library";
import { cx } from "@/utils/cx";
import { ItemLabel } from "./item-label";

export function DiffView({ lines, base, limit = 8 }: { lines: DiffLine[]; base?: string; limit?: number }) {
  const [all, setAll] = useState(false);
  if (!lines.length) return <p className="text-md text-tertiary">No changes from {base ?? "its base"}.</p>;
  const shown = all ? lines : lines.slice(0, limit);
  const groups = new Map<string, string[]>();
  for (const l of shown) groups.set(l.area, [...(groups.get(l.area) ?? []), l.change]);
  return (
    <div className="flex flex-col gap-3">
      {base && <p className="text-md text-tertiary">Changes compared with {base}:</p>}
      {[...groups].map(([area, changes]) => (
        <div key={area}>
          <h3 className="font-display text-lg text-primary">{area}</h3>
          <ul className="mt-1 list-disc pl-5 text-md text-secondary">
            {changes.map((c, i) => <li key={i}>{c}</li>)}
          </ul>
        </div>
      ))}
      {lines.length > limit && (
        <div><Button size="sm" color="link-color" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${lines.length} changes`}</Button></div>
      )}
    </div>
  );
}

export interface FilterCardData {
  id: string;
  slug: string;
  name: string;
  description: string;
  author: string;
  classes: string[];
  ascendancies: string[];
  purpose: string[];
  strictness: string;
  downloads: number;
  diffSummary: DiffLine[];
  kind?: string;
  /** poe2filters: made by this site (every listed filter since players' publishing was retired). */
  source?: "community" | "poe2filters";
  /** The base: "3-STRICT|NORMAL" (strictness). */
  baseKey?: string;
  /** The look it's drawn with (a template id), and how loud it is. */
  look?: string | null;
  loudness?: string | null;
  /** A few labels to preview (computed by the page from the filter's looks). */
  preview?: { text: string; look: Style }[];
  /** When it last changed (seconds), its version, and the game version it's made for. */
  updatedAt?: number;
  version?: string;
  gameVersion?: string;
  /** Its alert pack and our own sound pack (ids), and what its class, armor and ascendancy presets do. */
  pack?: string | null;
  library?: string | null;
  build?: string[];
}

/** "today", "3 days ago", "2 months ago". */
export function agoWords(sec: number | undefined, now = Date.now()): string {
  if (!sec) return "";
  const d = Math.floor((now / 1000 - sec) / 86400);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 30) return `${d} days ago`;
  const m = Math.floor(d / 30);
  return m < 12 ? `${m} month${m === 1 ? "" : "s"} ago` : `${Math.floor(m / 12)} year${m >= 24 ? "s" : ""} ago`;
}

/** What a filter is made of, in plain lines: its last update, look, sounds and build rules. */
export function aboutLines(f: FilterCardData): { title: string; text: string }[] {
  const out: { title: string; text: string }[] = [];
  const when = f.updatedAt ? new Date(f.updatedAt * 1000).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "";
  const v = f.version && f.version !== "0.0.0" ? `version ${f.version}` : "";
  if (when || v) {
    const what = "Rebuilt on the site's newest item tiers, with this filter's look, sounds and rules applied again.";
    out.push({ title: "Latest update", text: `${[when, v].filter(Boolean).join(", ")}. ${what}${f.gameVersion ? ` Made for PoE2 ${f.gameVersion}.` : ""}` });
  }
  const t = f.look ? templateById(f.look) : null;
  if (t && t.id === f.look) {
    const words = formWords(t.form ?? DEFAULT_FORM);
    out.push({ title: `Look: ${t.name}`, text: `${t.description}${words.length ? ` (${words.join(" · ")}.)` : ""}` });
    const lib = libraryById(f.library ?? undefined);
    const pack = soundPackById(f.pack ?? undefined);
    out.push({ title: "Sounds", text: f.loudness === "off" ? "Silent: no alert sounds."
      : `${lib ? `The game's built-in sounds, plus the extra ${lib.name} sound pack on PC when you have its .mp3 files (the desktop app adds them); on console the game's sounds only` : "The game's built-in sounds: nothing extra to download, the same on PC and console"}${pack ? `, in the ${pack.name} set` : ""}. Alerts play from where the item dropped, and the game's drop clink stays off while one plays.` });
    out.push({ title: "In game", text: "Uses every filter tool the game offers: text, frame and background colors with see-through levels, 45 label sizes, standing and flaring beams, minimap icons in 12 shapes, alert and drop sounds." });
  }
  if (f.build?.length) out.push({ title: "Build rules", text: `${f.build.join(". ")}.` });
  out.push({ title: "Make it yours", text: "Open it in the editor to change the look, sounds, class, ascendancy, armor and any single rule." });
  return out;
}

/** Who made a filter, said plainly on every card and filter page. */
export function SourceBadge({ size = "md" }: { source?: string; size?: "sm" | "md" }) {
  return <Badge size={size} color="brand">Made by poe2filters.com</Badge>;
}

/** A tag that lists every filter sharing it: /filters with that one choice set. */
function TagLink({ q, color = "gray", title, children }: { q: Record<string, string>; color?: "gray" | "brand" | "purple"; title?: string; children: React.ReactNode }) {
  return (
    <a href={`/filters?${new URLSearchParams(q)}`} title={title} className="rounded-full outline-focus-ring transition hover:brightness-125 focus-visible:outline-2">
      <Badge size="sm" color={color}>{children}</Badge>
    </a>
  );
}


/** A few drops (top currency, a unique, a waystone, a gem) drawn in a look, so a card shows how the filter looks. */
const SAMPLE: [string, Group, Rank][] = [["Divine Orb", "currency", "S"], ["Unique Belt", "unique", "A"], ["Waystone (Tier 15)", "map", "B"], ["Uncut Skill Gem", "gem", "C"]];
export function lookSample(look: string | null | undefined): { text: string; look: Style }[] {
  if (!look) return [];
  const t = templateById(look);
  return t ? SAMPLE.map(([text, g, r]) => ({ text, look: lookFor(t, g, r) })) : [];
}

/**
 * skin: a look picked on the page to show (and download) every filter in, in place of its own.
 * Filters uploaded as a plain file have no recipe (no look), so they always keep their own.
 */
export function FilterCard({ f, href, onDownload, onPreview, skin, previewing }: { f: FilterCardData; href: string; onDownload?: () => void; onPreview?: () => void; skin?: string; previewing?: boolean }) {
  const [open, setOpen] = useState(false);
  const ago = agoWords(f.updatedAt);
  const shown = f.look && skin ? skin : f.look;
  const sample = f.preview?.length && !skin ? f.preview.slice(0, 4) : lookSample(shown);
  const skinT = skin && f.look ? templateById(skin) : null;
  return (
    <article className={cx("p2-plate p2-plate-link flex w-full flex-col overflow-hidden rounded-xl border bg-secondary", previewing && "ring-2 ring-brand")}>
      {sample.length ? (
        <div className="lp2-sample flex min-h-20 flex-wrap items-center justify-center gap-2 px-3 py-4" aria-hidden>
          {sample.map((p, i) => <ItemLabel key={i} text={p.text} look={p.look} scale={0.8} />)}
        </div>
      ) : null}
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3 className="font-display text-lg text-primary"><a href={href} className="outline-focus-ring hover:text-brand-secondary focus-visible:outline-2">{f.name}</a></h3>
        </div>
        <p className="line-clamp-2 text-md text-secondary">{f.description}</p>
        <div className="flex flex-wrap gap-1.5">
          <SourceBadge source={f.source} size="sm" />
          {f.kind === "skin" && <TagLink q={{ kind: "skin" }} color="purple" title="Every skin">Skin</TagLink>}
          {f.kind === "module" && <Badge size="sm" color="purple">Module</Badge>}
          {f.ascendancies.length
            ? f.ascendancies.slice(0, 2).map((a) => <TagLink key={a} q={{ ascendancy: a }} color="brand" title={`Filters for ${a}`}>{a}</TagLink>)
            : f.classes.slice(0, 2).map((c) => <TagLink key={c} q={{ class: c }} color="brand" title={c === "Any" ? "Filters for every class" : `Filters for ${c}`}>{c === "Any" ? "All classes" : c}</TagLink>)}
          {f.purpose.slice(0, 2).map((p) => <TagLink key={p} q={{ purpose: p }} title={`Filters for ${PURPOSES[p] ?? p}`}>{PURPOSES[p] ?? p}</TagLink>)}
          {skinT && <Badge size="sm" color="brand">{`In ${skinT.name}`}</Badge>}
          {!skinT && f.look && templateById(f.look) && (
            <TagLink q={{ look: f.look }} title="Every filter in this look">
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex overflow-hidden rounded-sm" aria-hidden>{templateById(f.look)!.swatch.slice(0, 3).map((c, i) => <i key={i} className="block size-2.5" style={{ background: c }} />)}</span>
                {templateById(f.look)!.name}
              </span>
            </TagLink>
          )}
          <TagLink q={{ strictness: f.strictness }} title="Filters with this strictness">{STRICTNESS_LABELS[f.strictness as Strictness] ?? f.strictness}</TagLink>
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={`about-${f.id}`}
            className="rounded text-xs text-tertiary underline decoration-dotted underline-offset-2 outline-focus-ring hover:text-brand-secondary focus-visible:outline-2">
            {ago ? `Updated ${ago}` : "About this filter"}{open ? " · hide" : " · what's in it"}
          </button>
        </div>
        {open && (
          <dl id={`about-${f.id}`} className="flex flex-col gap-2 rounded-lg border border-secondary bg-primary p-3 text-sm">
            {aboutLines(f).map((l) => (
              <div key={l.title}>
                <dt className="font-medium text-primary">{l.title}</dt>
                <dd className="text-tertiary">{l.text}</dd>
              </div>
            ))}
            <dd><a href={`/editor#fork=${f.id}`} className="text-brand-secondary underline outline-focus-ring focus-visible:outline-2">Customize in the editor</a> · <a href={href} className="text-brand-secondary underline outline-focus-ring focus-visible:outline-2">Full details</a></dd>
          </dl>
        )}
        {(onDownload || onPreview) && (
          <div className="flex gap-2">
            {onPreview && <Button size="sm" color={previewing ? "primary" : "secondary"} iconLeading={Eye} onClick={onPreview} aria-pressed={!!previewing} className="flex-1">{previewing ? "In the preview" : "Preview"}</Button>}
            {onDownload && <Button size="sm" color="secondary" iconLeading={Download01} onClick={onDownload} className="flex-1">{skinT ? "Download in this look" : "Download"}</Button>}
          </div>
        )}
      </div>
    </article>
  );
}

export function FilterCardSkeleton() {
  return (
    <div className="p2-plate flex animate-pulse flex-col gap-3 rounded-xl border bg-secondary p-4" aria-hidden>
      <div className="h-16 rounded-md bg-tertiary" />
      <div className="h-4 w-2/3 rounded bg-tertiary" />
      <div className="h-3 w-1/3 rounded bg-tertiary" />
      <div className="h-8 rounded bg-tertiary" />
    </div>
  );
}
