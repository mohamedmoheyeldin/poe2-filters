/** ItemLabel, MinimapIcon, BeamEffect: an in-game loot label drawn from a filter rule's look. */
import { useState, type CSSProperties } from "react";
import type { Icon, Style } from "@filter/style";
import { describeLook, EFFECT_CSS, ICON_PATH, labelLook } from "@filter/look";
import { playAlert } from "@filter/sound";
import { updatedAgo } from "@filter/prices";
import { cx } from "@/utils/cx";
import { artUrl, useArt } from "@/lib/item-art";

export function MinimapIcon({ icon, px = 14, className }: { icon: Icon; px?: number; className?: string }) {
  return (
    <svg viewBox="0 0 10 10" width={px} height={px} className={cx("shrink-0", className)} aria-label={`${icon.color} ${icon.shape} map icon`} role="img">
      <path d={ICON_PATH[icon.shape] ?? ICON_PATH.Circle} fill={EFFECT_CSS[icon.color] ?? "#fff"} stroke="#000" strokeWidth={0.6} />
    </svg>
  );
}

export function BeamEffect({ color, temp = false, height = 56 }: { color: string; temp?: boolean; height?: number }) {
  const c = EFFECT_CSS[color] ?? color;
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute bottom-full left-1/2 -z-10 w-1 -translate-x-1/2 blur-[0.6px]"
      style={{ height: temp ? height / 2 : height, opacity: temp ? 0.55 : 0.85, background: `linear-gradient(to top, ${c}, transparent)` }}
    />
  );
}

/** What the hover card says about a label. */
export interface LabelInfo {
  subtitle?: string; // "Normal · Stackable Currency"
  rule?: string; // "Shown by Currency, S tier"
  lines?: string[];
  hint?: string; // "Click to hear its sound"
  /** Today's trade value from the price source, and up to 14 daily values for a trend line (oldest first). */
  price?: { div: number; exPerDiv?: number; trend?: number[]; /** When fetched (unix seconds). */ at?: number; /** Rarely traded: rough price. */ low?: boolean };
}

/** "1.4 Divine Orbs", "35 Exalted Orbs" or "under 1 Exalted Orb". */
export function priceWords(div: number, exPerDiv?: number): string {
  if (div >= 1 || !exPerDiv) return `${div >= 10 ? Math.round(div) : div.toFixed(div >= 1 ? 1 : 2)} Divine Orb${div === 1 ? "" : "s"}`;
  const ex = div * exPerDiv;
  if (ex < 1) return "under 1 Exalted Orb";
  return `${ex >= 10 ? Math.round(ex) : ex.toFixed(1)} Exalted Orb${ex === 1 ? "" : "s"}`;
}

/** A small line of the last days' prices, with the change in percent. */
function Trend({ values }: { values: number[] }) {
  const w = 96, h = 24, lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || hi || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - ((v - lo) / span) * (h - 4)).toFixed(1)}`);
  const first = values[0], last = values[values.length - 1];
  const pct = first > 0 ? Math.round(((last - first) / first) * 100) : 0;
  const color = pct > 2 ? "var(--p2-success-text, #6fcf7f)" : pct < -2 ? "var(--p2-error-text, #f08a7a)" : "var(--p2-text-3, #a99f8e)";
  return (
    <span className="mt-1 flex items-center gap-2">
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="overflow-visible">
        <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={pts[pts.length - 1].split(",")[0]} cy={pts[pts.length - 1].split(",")[1]} r="2.2" fill={color} />
      </svg>
      <span className="text-xs" style={{ color }}>{pct > 0 ? "+" : ""}{pct}% in {values.length} days</span>
    </span>
  );
}

/** GGG's item image (hotlinked), hidden when there's none or it fails to load; the label itself is our own drawing. */
function ItemArt({ name }: { name: string }) {
  useArt();
  const [failed, setFailed] = useState(false);
  const url = artUrl(name);
  if (!url || failed) return null;
  return <img src={url} alt="" width={48} height={48} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="float-right ml-2 size-12 object-contain" />;
}

function HoverCard({ text, look, info }: { text: string; look: Style; info: LabelInfo }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none invisible absolute top-full left-1/2 z-40 mt-2 w-72 -translate-x-1/2 rounded-lg border border-primary bg-primary p-3 text-left font-body text-sm leading-snug text-secondary opacity-0 shadow-xl transition duration-150 group-hover/label:visible group-hover/label:opacity-100 group-focus-within/label:visible group-focus-within/label:opacity-100"
    >
      <ItemArt name={text} />
      <span className="block font-label text-md text-primary">{text}</span>
      {info.subtitle && <span className="block text-xs text-tertiary">{info.subtitle}</span>}
      {info.rule && <span className={cx("mt-2 block font-medium", look.hide ? "text-error-primary" : "text-primary")}>{info.rule}</span>}
      {info.price && (
        <span className="mt-2 block rounded-md border border-secondary bg-secondary px-2 py-1.5">
          <span className="block text-xs text-tertiary">Worth today (the price source{info.price.at ? `, ${updatedAgo(info.price.at, Date.now() / 1000)}` : ""})</span>
          <span className="block font-medium text-primary">{info.price.low ? "about " : ""}{priceWords(info.price.div, info.price.exPerDiv)}</span>
          {info.price.low && <span className="block text-xs text-tertiary">Rarely traded, so this price is rough.</span>}
          {info.price.trend && info.price.trend.length > 2 && <Trend values={info.price.trend} />}
        </span>
      )}
      <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-tertiary">
        {look.effect ? <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full" style={{ background: EFFECT_CSS[look.effect.color] }} />{look.effect.color} {look.effect.temp ? "short beam" : "beam"}</span> : <span>No beam</span>}
        {look.icon ? <span className="inline-flex items-center gap-1"><MinimapIcon icon={look.icon} px={12} />{look.icon.shape.replace(/([a-z])([A-Z])/g, "$1 $2")} map icon</span> : <span>No map icon</span>}
        <span>{look.sound ? `Sound ${look.sound.id} at ${look.sound.vol}` : "No sound"}</span>
        {look.size ? <span>Size {look.size}</span> : null}
      </span>
      {info.lines?.map((l, i) => <span key={i} className="mt-1 block text-xs text-tertiary">{l}</span>)}
      {info.hint && <span className="mt-2 block border-t border-secondary pt-2 text-xs text-tertiary">{info.hint}</span>}
    </span>
  );
}

export interface ItemLabelProps {
  text: string;
  look: Style;
  /** Hover / focus card with details (rule, beam, icon, sound). */
  info?: LabelInfo;
  scale?: number;
  showBeam?: boolean;
  showIcon?: boolean;
  /** Show hidden items dimmed (like holding Alt) instead of not at all. */
  showHidden?: boolean;
  /** Clicking plays the label's alert sound (and calls onSelect). */
  playSound?: boolean;
  onSelect?: () => void;
  className?: string;
}

export function ItemLabel(props: ItemLabelProps) {
  const label = <ItemLabelBody {...props} />;
  if (!props.info || (props.look.hide && props.showHidden === false)) return label;
  return (
    <span className="group/label relative inline-flex">
      {label}
      <HoverCard text={props.text} look={props.look} info={{ hint: props.playSound && props.look.sound ? "Click to hear its sound" : undefined, ...props.info }} />
    </span>
  );
}

function ItemLabelBody({ text, look, scale = 1, showBeam = false, showIcon = true, showHidden = true, playSound = false, onSelect, className, info }: ItemLabelProps) {
  const l = labelLook(look, scale);
  if (l.hidden && !showHidden) return null;
  const interactive = playSound || !!onSelect;
  const style: CSSProperties = {
    color: l.color,
    background: l.background,
    borderColor: l.borderColor,
    fontSize: l.fontPx,
  };
  const body = (
    <>
      {showIcon && l.icon && look.icon && <MinimapIcon icon={look.icon} px={l.icon.px} />}
      <span className="truncate">{text}</span>
      {showBeam && l.beam && look.effect && <BeamEffect color={look.effect.color} temp={look.effect.temp} />}
    </>
  );
  const cls = cx(
    "relative inline-flex max-w-full items-center gap-1.5 border px-[0.45em] py-[0.1em] font-label leading-tight whitespace-nowrap",
    l.hidden && "opacity-45 grayscale-[.6]",
    interactive && "cursor-pointer outline-focus-ring focus-visible:outline-2 focus-visible:outline-offset-2",
    className,
  );
  const title = info ? undefined : `${text}: ${describeLook(look)}`;
  if (!interactive) return <span className={cls} style={style} title={title}>{body}</span>;
  return (
    <button
      type="button"
      className={cls}
      style={style}
      title={title}
      aria-label={`${text}: ${describeLook(look)}`}
      onClick={() => {
        if (playSound && look.sound && !look.hide) playAlert(look.sound.id, look.sound.vol);
        onSelect?.();
      }}
    >
      {body}
    </button>
  );
}
