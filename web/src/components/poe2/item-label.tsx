/** ItemLabel, MinimapIcon, BeamEffect: an in-game loot label drawn from a filter rule's look. */
import { useState, type CSSProperties } from "react";
import type { Icon, Style } from "@filter/style";
import { describeLook, EFFECT_CSS, ICON_PATH, labelLook } from "@filter/look";
import { playSound as playRuleSound } from "@filter/sound";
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
        if (playSound && look.sound && !look.hide) playRuleSound(look.sound);
        onSelect?.();
      }}
    >
      {body}
    </button>
  );
}
