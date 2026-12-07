/** FilterCard, RatingStars, ReportButton, DiffView, TierListBoard: community pieces. */
import { useState } from "react";
import { Download01, Eye, Flag01, Star01 } from "@untitledui/icons";
import type { DiffLine } from "@shared/manifest";
import { PURPOSES, STRICTNESS_NAMES, type Strictness } from "@shared/lists";
import type { Style } from "@filter/style";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { NativeSelect } from "@/components/base/select/select-native";
import { TextArea } from "@/components/base/textarea/textarea";
import { Dialog, DialogTrigger, Modal, ModalOverlay } from "@/components/application/modals/modal";
import { NEVERSINK_LOOK, lookFor, templateById, type Group, type Rank } from "@filter/template";
import { cx } from "@/utils/cx";
import { ItemLabel } from "./item-label";
import { PublisherName } from "./publisher";

/** Stars 1-5. Read-only shows the average; interactive lets a signed-in player rate. */
export function RatingStars({ value, count, onRate, isDisabled, size = 16 }: { value: number | null; count?: number; onRate?: (n: number) => void; isDisabled?: boolean; size?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  const label = value ? `${value.toFixed(1)} out of 5${count !== undefined ? `, ${count} rating${count === 1 ? "" : "s"}` : ""}` : "Not rated yet";
  return (
    <div className="inline-flex items-center gap-1" role={onRate ? "radiogroup" : "img"} aria-label={onRate ? "Rate this filter" : label}>
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= Math.round(shown);
        const star = <Star01 width={size} height={size} className={filled ? "fill-current text-warning-500" : "text-quaternary"} aria-hidden />;
        return onRate ? (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={Math.round(value ?? 0) === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            disabled={isDisabled}
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(null)}
            onClick={() => onRate(n)}
            className="rounded outline-focus-ring focus-visible:outline-2 disabled:opacity-50"
          >
            {star}
          </button>
        ) : (
          <span key={n}>{star}</span>
        );
      })}
      <span className="ml-1 text-xs text-tertiary tabular-nums">{value ? `${value.toFixed(1)}${count !== undefined ? ` (${count})` : ""}` : "No ratings"}</span>
    </div>
  );
}

export function ReportButton({ onReport, isDisabled }: { onReport: (reason: string, note: string) => Promise<void>; isDisabled?: boolean }) {
  const [reason, setReason] = useState("broken");
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  return (
    <DialogTrigger>
      <Button size="sm" color="tertiary" iconLeading={Flag01} isDisabled={isDisabled}>Report</Button>
      <ModalOverlay isDismissable>
        <Modal>
          <Dialog>
            {({ close }) => (
              <div className="flex w-full max-w-md flex-col gap-4 rounded-xl bg-primary p-6 shadow-xl ring-1 ring-secondary">
                <h2 className="font-display text-xl text-primary">Report this filter</h2>
                {state === "sent" ? (
                  <>
                    <p className="text-md text-secondary">Thanks. The report is in the review queue.</p>
                    <Button onClick={close}>Close</Button>
                  </>
                ) : (
                  <>
                    <NativeSelect label="What's wrong?" value={reason} onChange={(e) => setReason(e.target.value)} options={[
                      { label: "It's broken (doesn't load in game)", value: "broken" },
                      { label: "It's copied from someone else", value: "copied" },
                      { label: "Abusive name or description", value: "abusive" },
                      { label: "Someone vandalised it (a bad community update)", value: "vandalism" },
                      { label: "Something else", value: "other" },
                    ]} />
                    <TextArea label="Details (optional)" value={note} onChange={setNote} maxLength={500} rows={3} />
                    {state === "error" && <p className="text-sm text-error-primary" role="alert">The report couldn't be sent. Try again in a minute.</p>}
                    <div className="flex justify-end gap-2">
                      <Button color="secondary" onClick={close}>Cancel</Button>
                      <Button isLoading={state === "sending"} onClick={async () => {
                        setState("sending");
                        try { await onReport(reason, note); setState("sent"); } catch { setState("error"); }
                      }}>Send report</Button>
                    </div>
                  </>
                )}
              </div>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}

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
          <h4 className="font-display text-lg text-primary">{area}</h4>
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
  authorTag?: string | null;
  authorAvatar?: string | null;
  authorId?: string | null;
  classes: string[];
  ascendancies: string[];
  purpose: string[];
  strictness: string;
  downloads: number;
  rating: number | null;
  ratingCount: number;
  diffSummary: DiffLine[];
  kind?: string;
  /** community: published by a player · neversink: NeverSink's own filter · poe2filters: a starter made by this site. */
  source?: "community" | "neversink" | "poe2filters";
  /** NeverSink rows: "3-STRICT|NORMAL" (strictness | colour style). */
  baseKey?: string;
  /** The look it's drawn with (a template id, or "neversink"), and how loud it is. */
  look?: string | null;
  loudness?: string | null;
  /** A few labels to preview (computed by the page from the filter's looks). */
  preview?: { text: string; look: Style }[];
}

/** Where a filter comes from, said plainly on every card and filter page. */
export const SOURCE_LABEL: Record<string, string> = {
  neversink: "NeverSink",
  poe2filters: "Custom filter by poe2filters.com",
  community: "Shared by a player",
};

export function SourceBadge({ source, size = "md" }: { source?: string; size?: "sm" | "md" }) {
  const s = source ?? "community";
  // NeverSink's own filters carry his name as a tag of its own; clicking it lists only his filters.
  if (s === "neversink") {
    return (
      <a href="/filters?source=neversink" title="Made by NeverSink. Show only NeverSink's filters"
        className={cx("inline-flex items-center rounded-full border border-[var(--p2-neversink)] bg-[var(--p2-neversink-bg)] font-bold tracking-wider text-[var(--p2-neversink)] uppercase outline-focus-ring hover:bg-[var(--p2-neversink)] hover:text-[var(--p2-bg)] focus-visible:outline-2",
          size === "sm" ? "px-2 py-0.5 text-xs" : "px-2.5 py-0.5 text-sm")}>
        NeverSink
      </a>
    );
  }
  const src = s in SOURCE_LABEL ? s : "community";
  return (
    <a href={`/filters?source=${src}`} title={src === "poe2filters" ? "Every filter made by poe2filters.com" : "Every filter shared by players"}
      className="rounded-full outline-focus-ring transition hover:brightness-125 focus-visible:outline-2">
      <Badge size={size} color={src === "poe2filters" ? "brand" : "gray"}>{SOURCE_LABEL[src]}</Badge>
    </a>
  );
}

/** A tag that lists every filter sharing it: /filters with that one choice set. */
function TagLink({ q, color = "gray", title, children }: { q: Record<string, string>; color?: "gray" | "brand" | "purple"; title?: string; children: React.ReactNode }) {
  return (
    <a href={`/filters?${new URLSearchParams(q)}`} title={title} className="rounded-full outline-focus-ring transition hover:brightness-125 focus-visible:outline-2">
      <Badge size="sm" color={color}>{children}</Badge>
    </a>
  );
}

const STYLE_LABEL: Record<string, string> = { NORMAL: "Normal", DARKMODE: "Dark Mode", CUSTOMSOUNDS: "Custom Sounds" };
const styleOf = (baseKey?: string) => /\|(\w+)$/.exec(baseKey ?? "")?.[1];
const styleName = (s: string) => STYLE_LABEL[s] ?? s.charAt(0) + s.slice(1).toLowerCase();

/** A few drops (top currency, a unique, a waystone, a gem) drawn in a look, so a card shows how the filter looks. */
const SAMPLE: [string, Group, Rank][] = [["Divine Orb", "currency", "S"], ["Unique Belt", "unique", "A"], ["Waystone (Tier 15)", "map", "B"], ["Uncut Skill Gem", "gem", "C"]];
type RGBA = [number, number, number, number];
const NS = (text: RGBA, border: RGBA, bg: RGBA, size: number): Style => ({ text, border, bg, size });
const NS_SAMPLE: Style[] = [
  NS([255, 0, 0, 255], [255, 0, 0, 255], [255, 255, 255, 255], 45), NS([255, 255, 255, 255], [255, 255, 255, 255], [175, 96, 37, 255], 45),
  NS([0, 0, 0, 255], [0, 0, 0, 255], [235, 235, 235, 255], 40), NS([27, 162, 155, 255], [27, 162, 155, 255], [8, 20, 20, 235], 38),
];
export function lookSample(look: string | null | undefined): { text: string; look: Style }[] {
  if (!look) return [];
  if (look === NEVERSINK_LOOK) return SAMPLE.map(([text], i) => ({ text, look: NS_SAMPLE[i] }));
  const t = templateById(look);
  return t ? SAMPLE.map(([text, g, r]) => ({ text, look: lookFor(t, g, r) })) : [];
}

/**
 * skin: a look picked on the page to show (and download) every filter in, in place of its own.
 * Filters uploaded as a plain file have no recipe (no look), so they always keep their own.
 */
export function FilterCard({ f, href, onDownload, onPreview, skin, previewing }: { f: FilterCardData; href: string; onDownload?: () => void; onPreview?: () => void; skin?: string; previewing?: boolean }) {
  const shown = f.look && skin ? skin : f.look;
  const sample = f.preview?.length && !skin ? f.preview.slice(0, 4) : lookSample(shown);
  const skinT = skin && f.look ? (skin === NEVERSINK_LOOK ? { name: "NeverSink's look" } : templateById(skin)) : null;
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
          <p className="text-sm text-tertiary">by <PublisherName p={{ id: f.authorId, displayName: f.author, tag: f.authorTag, avatar: f.authorAvatar }} size={20} /></p>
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
          {!skinT && f.look && f.look !== "neversink" && templateById(f.look) && (
            <TagLink q={{ look: f.look }} title="Every filter in this look">
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex overflow-hidden rounded-sm" aria-hidden>{templateById(f.look)!.swatch.slice(0, 3).map((c, i) => <i key={i} className="block size-2.5" style={{ background: c }} />)}</span>
                {templateById(f.look)!.name}
              </span>
            </TagLink>
          )}
          <TagLink q={{ strictness: f.strictness }} title="Filters with this strictness">{STRICTNESS_NAMES[f.strictness as Strictness] ?? f.strictness}</TagLink>
          {f.source === "neversink" && styleOf(f.baseKey) && (
            <TagLink q={{ source: "neversink", strictness: f.strictness }} title="NeverSink's other colour styles at this strictness">
              {styleName(styleOf(f.baseKey)!)} style · see all
            </TagLink>
          )}
        </div>
        <div className="mt-auto flex items-center justify-between gap-2">
          <RatingStars value={f.rating} count={f.ratingCount} size={14} />
          <span className="inline-flex items-center gap-1 text-xs text-tertiary tabular-nums"><Download01 className="size-3.5" aria-hidden />{f.downloads.toLocaleString()}</span>
        </div>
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

/** TierListBoard: ranked top lists (charts). */
export function TierListBoard({ title, items, hrefOf, quietEmpty }: {
  title: string; items: FilterCardData[]; hrefOf: (f: FilterCardData) => string;
  /** In a grid of many small lists: rows stack, and an empty list says so in one line, with no button. */
  quietEmpty?: boolean;
}) {
  // A new list nobody has downloaded from or rated yet: say so, instead of a column of zeros.
  const fresh = (f: FilterCardData) => !f.downloads && !f.ratingCount;
  const allFresh = items.length > 0 && items.every(fresh);
  return (
    <section className="p2-plate p2-center rounded-xl border bg-secondary p-5">
      <h3 className="font-display text-lg text-primary">{title}</h3>
      {allFresh && !quietEmpty && <p className="mt-1 text-sm text-tertiary">Too early to rank: nobody has downloaded or rated these yet, so they're the newest first. The order changes as players do.</p>}
      {items.length === 0 && quietEmpty ? (
        <p className="mt-2 text-md text-quaternary">Nothing here yet.</p>
      ) : items.length === 0 ? (
        <div className="mt-3 flex flex-col items-center gap-3">
          <p className="text-md text-tertiary">No filters here yet. Publish yours and it could be the first one on this list.</p>
          <Button size="sm" color="secondary" href="/publish">Publish a filter</Button>
        </div>
      ) : (
        <ol className="mt-3 flex flex-col divide-y divide-secondary">
          {items.map((f, i) => (
            <li key={f.id} className="flex items-center gap-3 py-3">
              <span aria-label={`Rank ${i + 1}`}
                className={cx("flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold tabular-nums",
                  i < 3 ? "border-brand bg-brand-primary/15 text-brand-secondary" : "border-secondary text-tertiary")}>{i + 1}</span>
              <div className={cx("flex min-w-0 flex-1 flex-col gap-1", !quietEmpty && "sm:flex-row sm:items-center sm:gap-3")}>
                <a href={hrefOf(f)} className={cx("min-w-0 truncate text-md font-medium text-primary outline-focus-ring hover:text-brand-secondary focus-visible:outline-2", !quietEmpty && "sm:flex-1")}>{f.name}</a>
                {fresh(f) ? (
                  <span className="w-fit shrink-0 rounded-full border border-brand px-2 py-0.5 text-xs font-semibold text-brand-secondary">New</span>
                ) : (
                  <div className="flex items-center gap-3">
                    <RatingStars value={f.rating} size={14} />
                    <span className="text-sm text-tertiary tabular-nums">{f.downloads.toLocaleString()} {f.downloads === 1 ? "download" : "downloads"}</span>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
