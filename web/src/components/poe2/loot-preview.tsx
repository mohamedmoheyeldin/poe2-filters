/**
 * LootPreview: labels scattered on a ground scene, with beams and map icons. Click a label to hear
 * its sound and select it. Backgrounds are drawn in a canvas (no game art): readability check
 * across dark, bright, snowy and busy scenes.
 */
import { useMemo, useState } from "react";
import type { Style } from "@filter/style";
import { cx } from "@/utils/cx";
import { ItemLabel } from "./item-label";

export const BACKGROUNDS: Record<string, { name: string; base: string; light: string; dark: string; fleck?: string }> = {
  cave: { name: "Dark cave", base: "#1b1d22", light: "#2a2d35", dark: "#0e0f12" },
  woods: { name: "Woods", base: "#1d2216", light: "#2c321f", dark: "#12150d" },
  desert: { name: "Bright desert", base: "#8a7350", light: "#a88f68", dark: "#5f4c33" },
  snow: { name: "Snow", base: "#c9cfd6", light: "#e8edf2", dark: "#9aa3ad" },
  jungle: { name: "Jungle", base: "#173020", light: "#24452d", dark: "#0d1c12" },
  fight: { name: "Busy fight", base: "#241a18", light: "#3a2622", dark: "#120c0b", fleck: "#c8471f" },
};

const cache = new Map<string, string>();
export function groundTexture(key: string): string {
  if (cache.has(key) || typeof document === "undefined") return cache.get(key) ?? "";
  const g = BACKGROUNDS[key] ?? BACKGROUNDS.cave;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d");
  if (!x) return ""; // no canvas (old or locked-down browsers): plain colour background
  x.fillStyle = g.base;
  x.fillRect(0, 0, 256, 256);
  let seed = key.length * 977 + key.charCodeAt(0);
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) {
    x.fillStyle = rnd() > 0.5 ? g.light : g.dark;
    x.globalAlpha = 0.08 + rnd() * 0.25;
    x.beginPath();
    x.arc(rnd() * 256, rnd() * 256, 1 + rnd() * 5, 0, Math.PI * 2);
    x.fill();
  }
  if (g.fleck) {
    for (let i = 0; i < 120; i++) {
      x.fillStyle = g.fleck;
      x.globalAlpha = 0.2 + rnd() * 0.5;
      x.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 3, 1 + rnd() * 3);
    }
  }
  x.globalAlpha = 1;
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}

export interface PreviewItem {
  key: string;
  text: string;
  look: Style;
}

export interface LootPreviewProps {
  items: PreviewItem[];
  background?: string;
  onBackgroundChange?: (k: string) => void;
  showHidden?: boolean;
  alwaysBeams?: boolean;
  onSelect?: (item: PreviewItem) => void;
  selectedKey?: string | null;
  /** Loading / empty states. */
  isLoading?: boolean;
  emptyText?: string;
  compact?: boolean;
}

export function LootPreview({ items, background, onBackgroundChange, showHidden = false, alwaysBeams = true, onSelect, selectedKey, isLoading, emptyText = "No items to show yet.", compact }: LootPreviewProps) {
  const [bgLocal, setBgLocal] = useState("cave");
  const bg = background ?? bgLocal;
  const tex = useMemo(() => groundTexture(bg), [bg]);
  const visible = items.filter((i) => showHidden || !i.look.hide);
  return (
    <div className="flex flex-col gap-3">
      {onBackgroundChange !== undefined || background === undefined ? (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Preview background">
          {Object.entries(BACKGROUNDS).map(([k, g]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={k === bg}
              onClick={() => (onBackgroundChange ? onBackgroundChange(k) : setBgLocal(k))}
              className={cx(
                "flex h-10 w-24 items-end justify-center rounded-lg border bg-cover pb-1 text-xs font-medium text-white [text-shadow:0_0_4px_#000] outline-focus-ring transition focus-visible:outline-2",
                k === bg ? "border-brand ring-2 ring-brand" : "border-primary",
              )}
              style={{ backgroundImage: `url(${groundTexture(k)})` }}
            >
              {g.name}
            </button>
          ))}
        </div>
      ) : null}
      <div
        className={cx(
          "relative flex flex-wrap content-start justify-center gap-x-3 gap-y-7 overflow-hidden rounded-lg border border-secondary bg-cover shadow-[inset_0_0_70px_rgba(0,0,0,.85)]",
          compact ? "min-h-28 px-4 pt-14 pb-4" : "min-h-80 px-8 pt-16 pb-8",
        )}
        style={{ backgroundImage: tex ? `url(${tex})` : undefined, backgroundColor: (BACKGROUNDS[bg] ?? BACKGROUNDS.cave).base }}
        aria-busy={isLoading}
      >
        {isLoading && <p className="m-auto text-sm text-secondary">Loading the preview…</p>}
        {!isLoading && visible.length === 0 && <p className="m-auto rounded-md bg-primary/80 px-3 py-2 text-sm text-secondary">{emptyText}</p>}
        {!isLoading &&
          visible.map((it) => (
            <ItemLabel
              key={it.key}
              text={it.text}
              look={it.look}
              showBeam={alwaysBeams || !it.look.effect?.temp}
              showHidden={showHidden}
              playSound
              onSelect={onSelect ? () => onSelect(it) : undefined}
              className={cx(selectedKey === it.key && "outline-2 outline-offset-2 outline-white")}
            />
          ))}
      </div>
    </div>
  );
}
