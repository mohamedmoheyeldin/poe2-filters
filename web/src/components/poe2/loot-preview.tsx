/**
 * LootPreview: a patch of ground after a fight, with the loot lying on it the way the game shows
 * it. Labels sit over their drop point and push each other apart like in game, light beams rise
 * from the drops behind every label, and a minimap shows the map icons. Hover a label for the rule
 * that shows it (and its sound, if turned on), click to hear it, Ctrl+click for the rule text,
 * hold Alt (or tick the box) for hidden items.
 *
 * Grounds are our own canvas art (no game screenshots), the player's own screenshot, or images
 * the site owner placed in /img/grounds.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Style } from "@filter/style";
import { EFFECT_CSS, labelPx } from "@filter/look";
import { cx } from "@/utils/cx";
import { ItemLabel, MinimapIcon, type LabelInfo } from "./item-label";

import { BACKGROUNDS, groundTexture } from "@filter/ground";
export { BACKGROUNDS, groundTexture };

export type Rarity = "Normal" | "Magic" | "Rare" | "Unique" | "Currency" | "Gem" | "Quest";

export interface PreviewItem {
  key: string;
  text: string;
  look: Style;
  /** Name colour when the filter doesn't set one (the game's own rarity colours). */
  rarity?: Rarity;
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
  isLoading?: boolean;
  emptyText?: string;
  compact?: boolean;
  /** Ctrl+click on a label: show the rule behind it. */
  onRule?: (item: PreviewItem) => void;
  /** Show hidden items because the host says so (e.g. Alt held in the page around a frame). */
  forceHidden?: boolean;
}

/** The game's default name colours. */
export const RARITY_TEXT: Record<Rarity, [number, number, number, number]> = {
  Normal: [200, 200, 200, 255],
  Magic: [136, 136, 255, 255],
  Rare: [255, 255, 119, 255],
  Unique: [175, 96, 37, 255],
  Currency: [170, 158, 130, 255],
  Gem: [27, 162, 155, 255],
  Quest: [74, 230, 58, 255],
};

const MY_SHOT = "poe2f.preview.myScreenshot";
const OPTS = "poe2f.preview.options";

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

let extraGrounds: Promise<{ file: string; name: string }[]> | null = null;
function loadExtraGrounds() {
  extraGrounds ??= fetch("/img/grounds/index.json").then((r) => (r.ok ? r.json() : [])).catch(() => []);
  return extraGrounds;
}

// ---------- layout: drop points, then labels pushed apart like the game does ----------

interface Placed { it: PreviewItem; look: Style; x: number; y: number; dropX: number; dropY: number; w: number; h: number; font: number }

let measureCtx: CanvasRenderingContext2D | null = null;
function textWidth(text: string, px: number): number {
  measureCtx ??= document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * px * 0.6;
  measureCtx.font = `${px}px "Alegreya SC", Georgia, serif`;
  return measureCtx.measureText(text).width;
}

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) % 2147483646 || 7;
}

function layout(items: { it: PreviewItem; look: Style }[], W: number, H: number, scale: number): Placed[] {
  let s = hashSeed(items.map((i) => i.it.key).join("|"));
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  const n = Math.max(1, Math.min(4, Math.round(items.length / 9), Math.floor(W / 260)));
  const centers = Array.from({ length: n }, (_, i) => ({ x: (W * (i + 0.5)) / n + gauss() * (W / n) * 0.12, y: H * (0.55 + gauss() * 0.12) }));
  const placed: Placed[] = [];
  const pad = 3;
  const hits = (a: { x: number; y: number; w: number; h: number }) =>
    placed.some((b) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad);
  items.forEach(({ it, look }, i) => {
    const c = centers[i % n];
    const font = labelPx(look.size, scale);
    const w = Math.ceil(textWidth(it.text, font) + font * 0.9 + (look.icon ? font : 0));
    const h = Math.ceil(font * 1.32 + 2);
    const dropX = Math.min(W - 30, Math.max(30, c.x + gauss() * (W / n) * 0.32));
    const dropY = Math.min(H - 24, Math.max(H * 0.26, c.y + gauss() * H * 0.2));
    let best = { x: dropX - w / 2, y: dropY - h - 6 };
    // Like the game: try the spot above the drop, then step up and down until it's free.
    for (let k = 0; k < 40; k++) {
      const step = Math.ceil(k / 2) * (h + 2) * (k % 2 ? -1 : 1);
      const nudge = k > 12 ? ((k % 4) - 1.5) * w * 0.35 : 0;
      const cand = { x: Math.min(W - w - 4, Math.max(4, dropX - w / 2 + nudge)), y: Math.min(H - h - 4, Math.max(4, dropY - h - 6 + step)), w, h };
      if (!hits(cand)) { best = cand; break; }
    }
    placed.push({ it, look, x: best.x, y: best.y, dropX, dropY, w, h, font });
  });
  return placed;
}

// ---------- beams ----------

function Beam({ p, on, H, temp }: { p: Placed; on: boolean; H: number; temp: boolean }) {
  const color = EFFECT_CSS[p.look.effect!.color] ?? "#ffffff";
  const height = temp ? Math.min(p.dropY, H * 0.45) : p.dropY + 20;
  return (
    <div
      aria-hidden
      className={cx("lp2-beam", on ? "lp2-beam-in" : "lp2-beam-out", temp && "lp2-beam-temp")}
      style={{ left: p.dropX, top: p.dropY - height, height, ["--beam" as string]: color } as CSSProperties}
    >
      <span className="lp2-beam-glow" />
      <span className="lp2-beam-core" />
      <span className="lp2-beam-pool" />
    </div>
  );
}

// ---------- the component ----------

export function LootPreview({ items, background, onBackgroundChange, showHidden = false, alwaysBeams = true, onSelect, selectedKey, isLoading, emptyText = "No items to show yet.", compact, onRule, forceHidden = false }: LootPreviewProps) {
  const saved = useMemo(() => {
    try { return JSON.parse(localStorage.getItem(OPTS) || "{}") as Record<string, boolean | string>; } catch { return {}; }
  }, []);
  const [bgLocal, setBgLocal] = useState((saved.bg as string) || "cave");
  const [mine, setMine] = useState<string | null>(() => (typeof localStorage !== "undefined" ? localStorage.getItem(MY_SHOT) : null));
  const [extra, setExtra] = useState<{ file: string; name: string }[]>([]);
  const [shotError, setShotError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [altHeld, setAltHeld] = useState(false);
  const [opt, setOpt] = useState({
    beams: (saved.beams as boolean | undefined) ?? alwaysBeams,
    hidden: (saved.hidden as boolean | undefined) ?? showHidden,
    minimap: (saved.minimap as boolean | undefined) ?? true,
    sound: (saved.sound as boolean | undefined) ?? false,
  });
  const setO = (p: Partial<typeof opt>) => {
    const next = { ...opt, ...p };
    setOpt(next);
    try { localStorage.setItem(OPTS, JSON.stringify({ ...next, bg: bgLocal })); } catch { /* private mode */ }
  };
  useEffect(() => { if (!compact) loadExtraGrounds().then(setExtra); }, [compact]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => e.key === "Alt" && (e.preventDefault(), setAltHeld(true));
    const up = (e: KeyboardEvent) => e.key === "Alt" && setAltHeld(false);
    const blur = () => setAltHeld(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, []);

  // Scene size follows the page width; re-layout once the label font has loaded.
  const sceneRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  const [fontsReady, setFontsReady] = useState(0);
  useLayoutEffect(() => {
    const el = sceneRef.current;
    if (!el) return;
    // No size yet (hidden tab, or a test without layout): lay out for a typical width.
    const measure = () => setW(el.clientWidth || 960);
    measure();
    document.fonts?.ready.then(() => setFontsReady((n) => n + 1));
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = compact ? 300 : W < 640 ? 460 : 560;
  const scale = compact ? 0.85 : W < 640 ? 0.8 : 1;

  const bg = background ?? bgLocal;
  const pick = (k: string) => {
    if (onBackgroundChange) onBackgroundChange(k);
    else {
      setBgLocal(k);
      try { localStorage.setItem(OPTS, JSON.stringify({ ...opt, bg: k })); } catch { /* private mode */ }
    }
  };
  const photo = bg === "mine" ? mine : bg.startsWith("file:") ? `/img/grounds/${bg.slice(5)}` : null;
  const tex = useMemo(() => (photo ? "" : groundTexture(bg)), [bg, photo]);
  const revealHidden = opt.hidden || altHeld || forceHidden;

  const placed = useMemo(() => {
    if (!W) return [];
    const shown = items
      .filter((i) => revealHidden || !i.look.hide)
      .map((it) => ({ it, look: { ...it.look, text: it.look.text ?? (it.rarity ? RARITY_TEXT[it.rarity] : undefined) } as Style }));
    return layout(shown, W, H, scale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, W, H, scale, revealHidden, fontsReady]);

  const thumb = (k: string, name: string, img: string, on: boolean, click: () => void) => (
    <button key={k} type="button" role="radio" aria-checked={on} onClick={click}
      className={cx("flex h-10 w-24 items-end justify-center rounded-lg border bg-cover bg-center pb-1 text-xs font-medium text-white [text-shadow:0_0_4px_#000] outline-focus-ring transition focus-visible:outline-2", on ? "border-brand ring-2 ring-brand" : "border-primary")}
      style={{ backgroundImage: `url(${img})` }}>{name}</button>
  );
  const box = (label: string, on: boolean, set: (v: boolean) => void) => (
    <label className="inline-flex cursor-pointer items-center gap-2"><input type="checkbox" className="accent-[var(--color-brand-500)]" checked={on} onChange={(e) => set(e.target.checked)} />{label}</label>
  );
  const iconItems = placed.filter((p) => p.look.icon && !p.look.hide);

  return (
    <div className="flex flex-col gap-3">
      {!compact && (onBackgroundChange !== undefined || background === undefined) && (
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Preview background">
          {Object.entries(BACKGROUNDS).map(([k, g]) => thumb(k, g.name, groundTexture(k), k === bg, () => pick(k)))}
          {extra.map((g) => thumb(`file:${g.file}`, g.name, `/img/grounds/${g.file}`, bg === `file:${g.file}`, () => pick(`file:${g.file}`)))}
          {mine && thumb("mine", "My screenshot", mine, bg === "mine", () => pick("mine"))}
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
        </div>
      )}

      <div ref={sceneRef} className="lp2-scene relative w-full rounded-lg border border-secondary" style={{ height: H }} aria-busy={isLoading} onMouseLeave={() => setHovered(null)}>
        {/* Ground, light and beams are clipped to the scene; labels and their cards are not. */}
        <div aria-hidden className="absolute inset-0 overflow-hidden rounded-lg"
          style={{
            backgroundImage: photo ? `url(${photo})` : tex ? `url(${tex})` : undefined,
            backgroundColor: (BACKGROUNDS[bg] ?? BACKGROUNDS.cave).base,
            backgroundSize: photo ? "cover" : "512px",
            backgroundPosition: "center",
          }}>
          <div className="lp2-light absolute inset-0" />
          {placed.map((p) => (
            <span key={`s-${p.it.key}`} className="lp2-drop" style={{ left: p.dropX, top: p.dropY }} />
          ))}
          {placed.filter((p) => p.look.effect && !p.look.hide).map((p) => {
            const temp = !!p.look.effect!.temp && !opt.beams;
            const on = hovered ? hovered === p.it.key : true;
            return <Beam key={`b-${p.it.key}-${temp}`} p={p} on={on} H={H} temp={temp} />;
          })}
          <div className="lp2-vignette absolute inset-0" />
        </div>

        {isLoading && <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-sm text-secondary">Loading the preview…</p>}
        {!isLoading && W > 0 && placed.length === 0 && (
          <p className="absolute top-1/2 left-1/2 w-fit -translate-x-1/2 -translate-y-1/2 rounded-md bg-primary/80 px-3 py-2 text-sm text-secondary">{emptyText}</p>
        )}

        {!isLoading && placed.map((p) => (
          <div
            key={p.it.key}
            className={cx("lp2-label absolute", hovered && hovered !== p.it.key && "lp2-dim", hovered === p.it.key && "z-30")}
            style={{ left: p.x, top: p.y, ["--glow" as string]: p.look.text ? `rgba(${p.look.text[0]},${p.look.text[1]},${p.look.text[2]},.6)` : "rgba(230,220,200,.45)" } as CSSProperties}
            onMouseEnter={() => {
              setHovered(p.it.key);
              if (opt.sound && p.look.sound && !p.look.hide) void import("@filter/sound").then((m) => m.playAlert(p.look.sound!.id, p.look.sound!.vol));
            }}
            onMouseLeave={() => setHovered((h) => (h === p.it.key ? null : h))}
            onFocus={() => setHovered(p.it.key)}
            onBlur={() => setHovered((h) => (h === p.it.key ? null : h))}
            onClickCapture={(e) => {
              if ((e.ctrlKey || e.metaKey) && onRule) {
                e.preventDefault();
                e.stopPropagation();
                onRule(p.it);
              }
            }}
          >
            <ItemLabel
              text={p.it.text}
              look={p.look}
              info={{ ...(p.it.info ?? {}), hint: [p.look.sound && !p.look.hide ? "Click to hear its sound" : "", onRule ? "Ctrl+click to see the rule" : ""].filter(Boolean).join(" · ") || undefined }}
              scale={scale}
              showHidden
              playSound
              onSelect={onSelect ? () => onSelect(p.it) : undefined}
              className={cx("lp2-face", p.look.hide && "lp2-hidden", selectedKey === p.it.key && "outline-2 outline-offset-2 outline-white")}
            />
          </div>
        ))}

        {opt.minimap && !compact && placed.length > 0 && W > 0 && (
          <div aria-label="Minimap" role="img" className="lp2-minimap absolute top-3 right-3 z-20" style={{ width: 210, height: Math.round((210 * H) / W) + 14 }}>
            <span className="lp2-player" />
            {iconItems.map((p) => (
              <span key={`m-${p.it.key}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${(p.dropX / W) * 100}%`, top: `${(p.dropY / H) * 100}%` }}>
                <MinimapIcon icon={p.look.icon!} px={[15, 12, 9][p.look.icon!.size] ?? 12} />
              </span>
            ))}
          </div>
        )}
        {!compact && (
          <span className={cx("absolute top-3 left-3 z-20 rounded-md border px-2 py-1 text-xs font-semibold transition", revealHidden ? "border-brand bg-brand-solid text-white" : "border-primary bg-primary/70 text-tertiary")}>
            {revealHidden ? "Showing hidden items" : "Hold Alt: show hidden items"}
          </span>
        )}
      </div>

      {!compact && (
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-secondary">
          {box("Always show beams", opt.beams, (v) => setO({ beams: v }))}
          {box("Show hidden items", opt.hidden, (v) => setO({ hidden: v }))}
          {box("Minimap", opt.minimap, (v) => setO({ minimap: v }))}
          {box("Alert sounds on hover", opt.sound, (v) => setO({ sound: v }))}
        </div>
      )}
    </div>
  );
}
