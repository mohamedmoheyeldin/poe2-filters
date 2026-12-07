/**
 * LootPreview: drops lying on the ground in piles, like in game: beams rise from them, map icons
 * on the labels, hover (or focus) a label for which rule shows it, click to hear its sound.
 * Grounds are drawn in a canvas (our own art, no game screenshots): dark, bright, snowy and busy
 * scenes, to check labels stay readable.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { Style } from "@filter/style";
import { cx } from "@/utils/cx";
import { ItemLabel, type LabelInfo } from "./item-label";

export const BACKGROUNDS: Record<string, { name: string; base: string; light: string; dark: string; feature: "stones" | "leaves" | "dunes" | "snow" | "embers" }> = {
  cave: { name: "Dark cave", base: "#1b1d22", light: "#2d3038", dark: "#0c0d10", feature: "stones" },
  woods: { name: "Woods", base: "#1f2417", light: "#323a22", dark: "#10130b", feature: "leaves" },
  desert: { name: "Bright desert", base: "#8f7752", light: "#b39a6e", dark: "#5f4c33", feature: "dunes" },
  snow: { name: "Snow", base: "#c3cad3", light: "#eef2f6", dark: "#8d97a3", feature: "snow" },
  jungle: { name: "Jungle", base: "#18321f", light: "#2c5735", dark: "#0b1a10", feature: "leaves" },
  fight: { name: "Busy fight", base: "#231816", light: "#3c2622", dark: "#0f0908", feature: "embers" },
};

const cache = new Map<string, string>();
export function groundTexture(key: string): string {
  if (cache.has(key) || typeof document === "undefined") return cache.get(key) ?? "";
  const g = BACKGROUNDS[key] ?? BACKGROUNDS.cave;
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const x = c.getContext("2d");
  if (!x) return ""; // no canvas (old or locked-down browsers): plain colour background
  let seed = key.length * 977 + key.charCodeAt(0) * 31;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  x.fillStyle = g.base;
  x.fillRect(0, 0, S, S);
  // Soil grain.
  for (let i = 0; i < 9000; i++) {
    x.fillStyle = rnd() > 0.5 ? g.light : g.dark;
    x.globalAlpha = 0.05 + rnd() * 0.2;
    x.beginPath();
    x.arc(rnd() * S, rnd() * S, 0.6 + rnd() * 3.5, 0, Math.PI * 2);
    x.fill();
  }
  // Large soft patches (light and shade).
  for (let i = 0; i < 18; i++) {
    const gx = rnd() * S, gy = rnd() * S, r = 40 + rnd() * 110;
    const grad = x.createRadialGradient(gx, gy, 0, gx, gy, r);
    grad.addColorStop(0, rnd() > 0.5 ? `${g.light}55` : `${g.dark}66`);
    grad.addColorStop(1, "transparent");
    x.globalAlpha = 1;
    x.fillStyle = grad;
    x.fillRect(gx - r, gy - r, r * 2, r * 2);
  }
  // Scene features.
  for (let i = 0; i < 70; i++) {
    const px = rnd() * S, py = rnd() * S;
    x.save();
    x.translate(px, py);
    x.rotate(rnd() * Math.PI * 2);
    if (g.feature === "leaves") {
      x.globalAlpha = 0.35 + rnd() * 0.4;
      x.fillStyle = rnd() > 0.4 ? g.light : "#3f6b33";
      for (let k = 0; k < 5; k++) {
        x.rotate((Math.PI * 2) / 5);
        x.beginPath();
        x.ellipse(10 + rnd() * 6, 0, 12 + rnd() * 10, 4 + rnd() * 3, 0, 0, Math.PI * 2);
        x.fill();
      }
    } else if (g.feature === "stones") {
      x.globalAlpha = 0.45;
      x.fillStyle = rnd() > 0.5 ? g.light : "#3a3e48";
      x.beginPath();
      const n = 5 + Math.floor(rnd() * 3), r = 4 + rnd() * 12;
      for (let k = 0; k < n; k++) x.lineTo(Math.cos((k / n) * Math.PI * 2) * r * (0.7 + rnd() * 0.5), Math.sin((k / n) * Math.PI * 2) * r * (0.7 + rnd() * 0.5));
      x.closePath();
      x.fill();
    } else if (g.feature === "dunes") {
      x.globalAlpha = 0.18;
      x.strokeStyle = g.dark;
      x.lineWidth = 2 + rnd() * 3;
      x.beginPath();
      x.moveTo(-60, 0);
      x.bezierCurveTo(-20, -12, 20, 12, 60, 0);
      x.stroke();
    } else if (g.feature === "snow") {
      x.globalAlpha = 0.5;
      x.fillStyle = rnd() > 0.5 ? "#ffffff" : "#a9b8c8";
      x.beginPath();
      x.ellipse(0, 0, 10 + rnd() * 30, 4 + rnd() * 10, 0, 0, Math.PI * 2);
      x.fill();
    } else {
      x.globalAlpha = 0.25 + rnd() * 0.5;
      x.fillStyle = rnd() > 0.6 ? "#e0601f" : rnd() > 0.5 ? "#7a1a12" : "#ffb347";
      x.fillRect(0, 0, 1 + rnd() * 3, 1 + rnd() * 3);
      if (rnd() > 0.8) {
        x.globalAlpha = 0.3;
        x.fillStyle = "#5a0d08";
        x.beginPath();
        x.ellipse(0, 0, 6 + rnd() * 14, 3 + rnd() * 6, 0, 0, Math.PI * 2);
        x.fill();
      }
    }
    x.restore();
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
  info?: LabelInfo;
  /** The filter rule that decided this item, as text (for Ctrl+click). */
  ruleText?: string;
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
  /** Ctrl+click on a label: show the rule behind it. */
  onRule?: (item: PreviewItem) => void;
}

const PILE = 6;
const MY_SHOT = "poe2f.preview.myScreenshot";

/** A screenshot the player chose, shrunk to a JPEG and kept only in this browser. */
async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(new Error("That file isn't an image"));
      i.src = url;
    });
    const scale = Math.min(1, 1600 / img.width);
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Extra scenes from /img/grounds/index.json ([{ "file": "x.jpg", "name": "..." }]): empty unless the
 * site owner adds images they have the rights to use.
 */
let extraGrounds: Promise<{ file: string; name: string }[]> | null = null;
function loadExtraGrounds() {
  extraGrounds ??= fetch("/img/grounds/index.json")
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => []);
  return extraGrounds;
}

export function LootPreview({ items, background, onBackgroundChange, showHidden = false, alwaysBeams = true, onSelect, selectedKey, isLoading, emptyText = "No items to show yet.", compact, onRule }: LootPreviewProps) {
  const [bgLocal, setBgLocal] = useState("cave");
  const [mine, setMine] = useState<string | null>(() => (typeof localStorage !== "undefined" ? localStorage.getItem(MY_SHOT) : null));
  const [extra, setExtra] = useState<{ file: string; name: string }[]>([]);
  const [shotError, setShotError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!compact) loadExtraGrounds().then(setExtra);
  }, [compact]);
  const [hovered, setHovered] = useState<string | null>(null);
  const [altHeld, setAltHeld] = useState(false);
  const [beamsAlways, setBeamsAlways] = useState(alwaysBeams);
  const [soundHover, setSoundHover] = useState(false);
  const [glow, setGlow] = useState(true);
  useEffect(() => {
    const down = (e: KeyboardEvent) => e.key === "Alt" && (e.preventDefault(), setAltHeld(true));
    const up = (e: KeyboardEvent) => e.key === "Alt" && setAltHeld(false);
    const blur = () => setAltHeld(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, []);
  const bg = background ?? bgLocal;
  const pick = (k: string) => (onBackgroundChange ? onBackgroundChange(k) : setBgLocal(k));
  const photo = bg === "mine" ? mine : bg.startsWith("file:") ? `/img/grounds/${bg.slice(5)}` : null;
  const tex = useMemo(() => (photo ? "" : groundTexture(bg)), [bg, photo]);
  const revealHidden = showHidden || altHeld;
  const visible = items.filter((i) => revealHidden || !i.look.hide);
  // Drops lie in piles: the most eye-catching labels first in each pile, like the game sorts them.
  const piles: PreviewItem[][] = [];
  for (let i = 0; i < visible.length; i += PILE) piles.push(visible.slice(i, i + PILE));

  const label = (it: PreviewItem, index: number, last: number, dir: number) => {
    // Hovering one label: its beam stays, every other beam puffs out (like the game's focus).
    const beamOn = hovered ? hovered === it.key : beamsAlways || !it.look.effect?.temp;
    return (
      <div
        key={it.key}
        className={cx("lp-slot", hovered && hovered !== it.key && "lp-dim", glow && "lp-glow", beamOn ? "lp-beam-in" : "lp-beam-out")}
        style={{ left: `${dir * (last - index) * 10 - (dir * last * 10) / 2}px`, ["--glow" as string]: it.look.text ? `rgba(${it.look.text[0]},${it.look.text[1]},${it.look.text[2]},.55)` : "rgba(230,220,200,.4)" }}
        onMouseEnter={() => {
          setHovered(it.key);
          if (soundHover && it.look.sound && !it.look.hide) void import("@filter/sound").then((m) => m.playAlert(it.look.sound!.id, it.look.sound!.vol));
        }}
        onMouseLeave={() => setHovered((h) => (h === it.key ? null : h))}
        onFocus={() => setHovered(it.key)}
        onBlur={() => setHovered((h) => (h === it.key ? null : h))}
        onClickCapture={(e) => {
          if ((e.ctrlKey || e.metaKey) && onRule) {
            e.preventDefault();
            e.stopPropagation();
            onRule(it);
          }
        }}
      >
        <ItemLabel
          text={it.text}
          look={it.look}
          info={{ ...(it.info ?? {}), hint: [it.look.sound && !it.look.hide ? "Click to hear its sound" : "", onRule ? "Ctrl+click to see the rule" : ""].filter(Boolean).join(" · ") || undefined }}
          scale={compact ? 0.9 : 0.85}
          showBeam
          showHidden={revealHidden}
          playSound
          onSelect={onSelect ? () => onSelect(it) : undefined}
          className={cx(selectedKey === it.key && "outline-2 outline-offset-2 outline-white")}
        />
      </div>
    );
  };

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
              onClick={() => pick(k)}
              className={cx(
                "flex h-10 w-24 items-end justify-center rounded-lg border bg-cover pb-1 text-xs font-medium text-white [text-shadow:0_0_4px_#000] outline-focus-ring transition focus-visible:outline-2",
                k === bg ? "border-brand ring-2 ring-brand" : "border-primary",
              )}
              style={{ backgroundImage: `url(${groundTexture(k)})` }}
            >
              {g.name}
            </button>
          ))}
          {extra.map((g) => (
            <button key={g.file} type="button" role="radio" aria-checked={bg === `file:${g.file}`} onClick={() => pick(`file:${g.file}`)}
              className={cx("flex h-10 w-24 items-end justify-center rounded-lg border bg-cover pb-1 text-xs font-medium text-white [text-shadow:0_0_4px_#000]", bg === `file:${g.file}` ? "border-brand ring-2 ring-brand" : "border-primary")}
              style={{ backgroundImage: `url(/img/grounds/${g.file})` }}>{g.name}</button>
          ))}
          {mine && (
            <button type="button" role="radio" aria-checked={bg === "mine"} onClick={() => pick("mine")}
              className={cx("flex h-10 w-24 items-end justify-center rounded-lg border bg-cover pb-1 text-xs font-medium text-white [text-shadow:0_0_4px_#000]", bg === "mine" ? "border-brand ring-2 ring-brand" : "border-primary")}
              style={{ backgroundImage: `url(${mine})` }}>My screenshot</button>
          )}
          <button type="button" onClick={() => fileRef.current?.click()} className="h-10 rounded-lg border border-dashed border-primary px-3 text-xs font-semibold text-secondary hover:border-brand hover:text-primary">
            {mine ? "Change my screenshot" : "Use my own screenshot"}
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" aria-label="Choose a screenshot from your game"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                const data = await shrinkImage(file);
                setShotError(null);
                setMine(data);
                try { localStorage.setItem(MY_SHOT, data); } catch { /* too big to keep: works until reload */ }
                pick("mine");
              } catch (err) {
                setShotError((err as Error).message);
              }
            }} />
          {shotError && <p className="w-full text-sm text-error-primary" role="alert">{shotError}</p>}
          {!compact && <p className="w-full text-xs text-tertiary">Take a screenshot in game (an empty spot on the ground works best) to see your labels on your own scene. It stays in this browser.</p>}
        </div>
      ) : null}
      <div
        className={cx(
          "relative isolate overflow-visible rounded-lg border border-secondary bg-cover shadow-[inset_0_0_90px_rgba(0,0,0,.85)]",
          compact ? "min-h-28 px-4 pt-14 pb-4" : "min-h-[26rem] px-6 pt-20 pb-10",
        )}
        style={{
          backgroundImage: photo ? `url(${photo})` : tex ? `url(${tex})` : undefined,
          backgroundColor: (BACKGROUNDS[bg] ?? BACKGROUNDS.cave).base,
          backgroundSize: photo ? "cover" : "512px",
          backgroundPosition: "center",
        }}
        aria-busy={isLoading}
        onMouseLeave={() => setHovered(null)}
      >
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-20 rounded-lg bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(0,0,0,.55)_88%,rgba(0,0,0,.85))]" />
        {!compact && (
          <span className={cx("absolute top-3 right-3 z-10 rounded-md border px-2 py-1 text-xs font-semibold transition", altHeld ? "border-brand bg-brand-solid text-white" : "border-primary bg-primary/70 text-tertiary")}>
            {altHeld ? "Showing hidden items" : "Hold Alt: show hidden items"}
          </span>
        )}
        {isLoading && <p className="py-16 text-center text-sm text-secondary">Loading the preview…</p>}
        {!isLoading && visible.length === 0 && <p className="mx-auto w-fit rounded-md bg-primary/80 px-3 py-2 text-sm text-secondary">{emptyText}</p>}
        {!isLoading && visible.length > 0 && (
          <div className={cx("flex flex-wrap items-start justify-center", compact ? "gap-x-4 gap-y-6" : "gap-x-10 gap-y-14")}>
            {piles.map((pile, i) => (
              <div key={i} className={cx("flex flex-col items-center gap-[3px]", !compact && i % 2 === 1 && "mt-10")}>
                {pile.map((it, k) => label(it, k, pile.length - 1, i % 2 === 0 ? 1 : -1))}
              </div>
            ))}
          </div>
        )}
      </div>
      {!compact && (
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-secondary">
          <label className="inline-flex cursor-pointer items-center gap-2"><input type="checkbox" className="accent-[var(--color-brand-500)]" checked={beamsAlways} onChange={(e) => setBeamsAlways(e.target.checked)} />Always show beams</label>
          <label className="inline-flex cursor-pointer items-center gap-2"><input type="checkbox" className="accent-[var(--color-brand-500)]" checked={soundHover} onChange={(e) => setSoundHover(e.target.checked)} />Alert sounds on hover</label>
          <label className="inline-flex cursor-pointer items-center gap-2"><input type="checkbox" className="accent-[var(--color-brand-500)]" checked={glow} onChange={(e) => setGlow(e.target.checked)} />Label glow on hover</label>
        </div>
      )}
    </div>
  );
}
