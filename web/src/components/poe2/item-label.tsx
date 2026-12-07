/** ItemLabel, MinimapIcon, BeamEffect: an in-game loot label drawn from a filter rule's look. */
import type { CSSProperties } from "react";
import type { Icon, Style } from "@filter/style";
import { describeLook, EFFECT_CSS, ICON_PATH, labelLook } from "@filter/look";
import { playAlert } from "@filter/sound";
import { cx } from "@/utils/cx";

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
      className="pointer-events-none absolute bottom-full left-1/2 w-1 -translate-x-1/2 blur-[0.6px]"
      style={{ height: temp ? height / 2 : height, opacity: temp ? 0.55 : 0.85, background: `linear-gradient(to top, ${c}, transparent)` }}
    />
  );
}

export interface ItemLabelProps {
  text: string;
  look: Style;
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

export function ItemLabel({ text, look, scale = 1, showBeam = false, showIcon = true, showHidden = true, playSound = false, onSelect, className }: ItemLabelProps) {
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
  const title = `${text}: ${describeLook(look)}`;
  if (!interactive) return <span className={cls} style={style} title={title}>{body}</span>;
  return (
    <button
      type="button"
      className={cls}
      style={style}
      title={title}
      aria-label={title}
      onClick={() => {
        if (playSound && look.sound && !look.hide) playAlert(look.sound.id, look.sound.vol);
        onSelect?.();
      }}
    >
      {body}
    </button>
  );
}
