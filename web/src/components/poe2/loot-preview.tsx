/**
 * LootPreview: a patch of ground after a fight, with the loot lying next to the player the way the
 * game shows it. Two layouts: "pile" (labels stacked in tight columns on both sides of the player,
 * like the game pushes them apart) and "stacked" (centered rows). Light beams fall from the top of
 * the scene onto every label that has one, and a minimap shows the map icons. Hover a label for the rule
 * that shows it (and its sound, if turned on), click to hear it, Ctrl+click for the rule text,
 * hold Alt (or tick the box) for hidden items.
 *
 * Grounds are our own canvas art (no game screenshots) or images the site owner placed in
 * /img/grounds.
 */
import { t } from "@/i18n";
import { UI } from "@/i18n/ui";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Style } from "@filter/style";
import { EFFECT_CSS, labelPx } from "@filter/look";
import { cx } from "@/utils/cx";
import { ItemLabel, MinimapIcon, type LabelInfo } from "./item-label";

import { BACKGROUNDS } from "@filter/ground";
// The ground, mist and minimap pictures are painted once ahead of time (scripts/ground-textures.mjs):
// painting them here cost the page up to seconds of work on every new ground.
import { fogTile, groundTile, minimapTile } from "@filter/ground-tex";
export { BACKGROUNDS };

export type Rarity = "Normal" | "Magic" | "Rare" | "Unique" | "Currency" | "Gem" | "Quest";

export interface PreviewItem {
  key: string;
  text: string;
  look: Style;
  /** Name color when the filter doesn't set one (the game's own rarity colors). */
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
  /** Below this scene width the labels go in rows and the minimap and Alt chip hide (phones). The editor's frame beside its controls uses less. */
  narrowBelow?: number;
}

/** The game's default name colors. */
export const RARITY_TEXT: Record<Rarity, [number, number, number, number]> = {
  Normal: [200, 200, 200, 255],
  Magic: [136, 136, 255, 255],
  Rare: [255, 255, 119, 255],
  Unique: [175, 96, 37, 255],
  Currency: [170, 158, 130, 255],
  Gem: [27, 162, 155, 255],
  Quest: [74, 230, 58, 255],
};

const OPTS = "poe2f.preview.options";


// Players could once upload their own screenshot; drop any copy an old visit left behind.
try { localStorage.removeItem("poe2f.preview.myScreenshot"); } catch { /* private mode */ }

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
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ (s.codePointAt(i) ?? 0), 16777619);
  return (h >>> 0) % 2147483646 || 7;
}

export type PreviewLayout = "pile" | "stacked";

/** Most important first: the game draws big, beamed labels on top of the pile. */
function weight(look: Style): number {
  return (look.size ?? 32) + (look.effect ? 20 : 0) + (look.icon ? 8 : 0) + (look.sound ? 6 : 0);
}

type Sizes = Record<string, { w: number; h: number }>;

/** A label's size: measured on screen once drawn, estimated from the text before that. */
function measure(it: PreviewItem, look: Style, scale: number, sizes: Sizes) {
  const font = labelPx(look.size, scale);
  const real = sizes[`${it.key}|${scale}|${look.size ?? ""}`];
  if (real) return { font, w: real.w, h: real.h };
  const w = Math.ceil(textWidth(it.text, font) + font * 1.1 + (look.icon ? font : 0));
  const h = Math.ceil(font * 1.3 + 2);
  return { font, w, h };
}

/** Where the player stands (the pile forms around them). */
export const playerAt = (W: number, H: number) => ({ x: W / 2, y: H * 0.6 });

/**
 * Pile: the way the game drops loot. Every item lands somewhere around the player (the most valuable
 * nearest), its label sits just above it, and labels that would overlap are nudged up or down to the
 * nearest free spot, so they end up in tight, touching clusters. Stacked: centered rows.
 * Returns the height the layout needs.
 */
function layout(items: { it: PreviewItem; look: Style }[], W: number, H: number, scale: number, mode: PreviewLayout, sizes: Sizes, top = 26): { placed: Placed[]; need: number } {
  let s = hashSeed(items.map((i) => i.it.key).join("|"));
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const sorted = items.map((x, i) => ({ ...x, i, ...measure(x.it, x.look, scale, sizes) })).sort((a, b) => weight(b.look) - weight(a.look) || a.i - b.i);
  const placed: Placed[] = [];
  // top: room for the beams' origin above the first row (more when the minimap sits over a small scene)

  if (mode === "stacked") {
    const maxW = Math.min(W - 24, Math.max(320, W * 0.8));
    const rows: (typeof sorted)[] = [[]];
    let rowW = 0;
    for (const x of sorted) {
      if (rowW && rowW + x.w + 6 > maxW) { rows.push([]); rowW = 0; }
      rows[rows.length - 1].push(x);
      rowW += x.w + 6;
    }
    let y = Math.max(top + 30, H * 0.2);
    for (const row of rows) {
      const total = row.reduce((t, x) => t + x.w + 6, -6);
      let x = (W - total) / 2;
      const rh = Math.max(...row.map((r) => r.h));
      for (const r of row) {
        placed.push({ it: r.it, look: r.look, x, y: y + (rh - r.h) / 2, dropX: x + r.w / 2, dropY: y + rh, w: r.w, h: r.h, font: r.font });
        x += r.w + 6;
      }
      y += rh + 6;
    }
    return { placed, need: y + 40 };
  }

  const p0 = playerAt(W, H);
  const p = { x: p0.x, y: Math.max(p0.y, top + 60) };
  const gap = 1;
  // The drop area: an ellipse (the camera looks down at an angle) big enough for every label.
  const area = sorted.reduce((t, x) => t + (x.w + gap) * (x.h + gap), 0);
  const aspect = 2.4;
  const want = Math.sqrt((area * 0.42 * aspect) / Math.PI) + 30;
  const a = Math.max(40, Math.min(want, W / 2 - 30));
  // A scene too small for the pile's width (the editor's frame) gets a taller pile instead of labels
  // running off its sides; the scene then grows to fit.
  const b = Math.max(a / aspect, Math.min(360, ((want / a) * want) / aspect));
  // In a scene too small for the pile, labels look for a free spot inside it (not past its sides).
  const fits = want <= a;
  const hits = (x: number, y: number, w: number, h: number) =>
    placed.some((q) => x < q.x + q.w + gap && x + w + gap > q.x && y < q.y + q.h + gap && y + h + gap > q.y);
  const n = sorted.length;
  sorted.forEach((x, i) => {
    // A sunflower spiral spreads drops evenly; a little jitter keeps it from looking drawn.
    const r = 0.04 + 0.96 * Math.sqrt((i + 0.6) / (n + 0.6));
    const ang = i * 2.39996 + rnd() * 0.5;
    const dropX = p.x + Math.cos(ang) * r * a + (rnd() - 0.5) * 10;
    const dropY = p.y - 8 + Math.sin(ang) * r * b + (rnd() - 0.5) * 6;
    const x0 = dropX - x.w / 2, y0 = dropY - x.h;
    let best: [number, number] | null = null;
    // Try the spot above the drop, then step up and down a label at a time, then a little sideways.
    for (let step = 0; step < (fits ? 40 : 80) && !best; step++) {
      const k = Math.ceil(step / 2) * (step % 2 ? -1 : 1);
      for (const dx of [0, x.w * 0.35, -x.w * 0.35, x.w * 0.7, -x.w * 0.7]) {
        const yy = y0 + k * (x.h + gap);
        if (yy < top) continue;
        const xx = fits ? x0 + dx : Math.max(6, Math.min(x0 + dx, W - 6 - x.w));
        if (!hits(xx, yy, x.w, x.h)) { best = [xx, yy]; break; }
      }
    }
    const [lx, ly] = best ?? [x0, y0];
    placed.push({ it: x.it, look: x.look, x: lx, y: ly, dropX, dropY, w: x.w, h: x.h, font: x.font });
  });
  // Keep the whole pile inside the scene.
  const minX = Math.min(...placed.map((q) => q.x)), maxX = Math.max(...placed.map((q) => q.x + q.w));
  const shift = minX < 6 ? 6 - minX : maxX > W - 6 ? W - 6 - maxX : 0;
  if (shift) for (const q of placed) { q.x += shift; q.dropX += shift; }
  // A pile wider than the scene: move what still sticks out back inside.
  for (const q of placed) {
    const x = Math.max(6, Math.min(q.x, W - 6 - q.w));
    if (x !== q.x) { q.dropX += x - q.x; q.x = x; }
  }
  // A taller pile (or a lowered top) needs room above the player too.
  const above = want > a || top > 26 ? (top + b + 20) / 0.6 : 0;
  const need = Math.max(Math.max(...placed.map((q) => q.y + q.h), p.y + 20) + 28, above);
  return { placed, need };
}

// ---------- beams: a shaft of light from above onto the item, a flare where it lands ----------

function Beam({ p, on, temp }: { p: Placed; on: boolean; temp: boolean }) {
  const color = EFFECT_CSS[p.look.effect!.color] ?? "#ffffff";
  // The column rises from just under its label to the top of the scene, so every beam stands apart.
  const x = p.x + p.w / 2, base = p.y + p.h + 4;
  const height = temp ? Math.min(base, 150) : base;
  return (
    <div
      aria-hidden
      className={cx("lp2-beam", on ? "lp2-beam-in" : "lp2-beam-out", temp && "lp2-beam-temp")}
      style={{ left: x, top: base - height, height, ["--beam" as string]: color } as CSSProperties}
    >
      <span className="lp2-beam-glow" />
      <span className="lp2-beam-core" />
      <span className="lp2-beam-pool" />
      <span className="lp2-beam-ring" />
      <i style={{ animationDelay: "0s" }} /><i style={{ animationDelay: "-1.1s", marginLeft: -4 }} /><i style={{ animationDelay: "-2.2s", marginLeft: 3 }} />
    </div>
  );
}

// ---------- floating motes: dust, leaves, sand, snow, spores or embers, drawn in a canvas ----------

function Motes({ kind, color, W, H, origin }: { kind: string; color: string; W: number; H: number; origin: { x: number; y: number } }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !W || !H) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * dpr; c.height = H * dpr;
    ctx.scale(dpr, dpr);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const N = Math.min(kind === "snow" ? 110 : 70, Math.round((W * H) / (kind === "snow" ? 7000 : 11000)));
    type M = { x: number; y: number; vx: number; vy: number; r: number; a: number; ph: number; rot: number };
    const make = (fresh: boolean): M => {
      const m: M = { x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0, r: 1, a: 0.6, ph: Math.random() * 6.28, rot: Math.random() * 6.28 };
      if (kind === "embers") { m.x = origin.x + (Math.random() - 0.5) * W * 0.9; m.y = fresh ? H + 10 : Math.random() * H; m.vx = (Math.random() - 0.3) * 0.25; m.vy = -0.35 - Math.random() * 0.6; m.r = 0.8 + Math.random() * 1.6; }
      else if (kind === "snow") { m.y = fresh ? -10 : m.y; m.vx = 0.15 + Math.random() * 0.25; m.vy = 0.35 + Math.random() * 0.5; m.r = 0.8 + Math.random() * 2; m.a = 0.5 + Math.random() * 0.5; }
      else if (kind === "sand") { m.x = fresh ? -20 : m.x; m.vx = 1.2 + Math.random() * 1.6; m.vy = (Math.random() - 0.5) * 0.15; m.r = 0.6 + Math.random(); m.a = 0.25 + Math.random() * 0.35; }
      else if (kind === "leaves") { m.y = fresh ? -10 : m.y; m.vx = 0.2 + Math.random() * 0.3; m.vy = 0.25 + Math.random() * 0.3; m.r = 2.5 + Math.random() * 2.5; m.a = 0.7; }
      else if (kind === "spores") { m.vx = (Math.random() - 0.5) * 0.2; m.vy = -0.05 - Math.random() * 0.15; m.r = 1 + Math.random() * 1.4; }
      else { m.vx = (Math.random() - 0.5) * 0.12; m.vy = (Math.random() - 0.6) * 0.1; m.r = 0.6 + Math.random() * 1.2; m.a = 0.3 + Math.random() * 0.5; }
      return m;
    };
    const ms = Array.from({ length: N }, () => make(false));
    let raf = 0, visible = true, t = 0;
    const draw = () => {
      t += 1;
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i];
        if (!reduce) {
          m.x += m.vx + (kind === "snow" || kind === "leaves" ? Math.sin(t / 40 + m.ph) * 0.3 : kind === "spores" ? Math.sin(t / 60 + m.ph) * 0.25 : 0);
          m.y += m.vy;
          m.rot += 0.02;
        }
        if (m.y < -20 || m.y > H + 20 || m.x < -30 || m.x > W + 30) { ms[i] = make(true); continue; }
        const tw = kind === "spores" || kind === "dust" || kind === "embers" ? 0.55 + 0.45 * Math.sin(t / 18 + m.ph * 3) : 1;
        ctx.globalAlpha = m.a * tw * (kind === "embers" ? Math.min(1, (m.y / H) * 1.6) : 1);
        if (kind === "leaves") {
          ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.rot); ctx.scale(1, Math.abs(Math.sin(m.rot * 1.3)) * 0.7 + 0.3);
          ctx.fillStyle = `rgb(${color})`; ctx.beginPath(); ctx.ellipse(0, 0, m.r, m.r * 0.45, 0, 0, 6.283); ctx.fill(); ctx.restore();
        } else if (kind === "sand") {
          ctx.strokeStyle = `rgb(${color})`; ctx.lineWidth = m.r; ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * 6, m.y); ctx.stroke();
        } else {
          const glow = kind === "embers" || kind === "spores";
          if (glow) {
            const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 4);
            g.addColorStop(0, `rgba(${color},.9)`); g.addColorStop(1, `rgba(${color},0)`);
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 4, 0, 6.283); ctx.fill();
          }
          ctx.fillStyle = glow ? "#fff6e0" : `rgb(${color})`;
          ctx.beginPath(); ctx.arc(m.x, m.y, glow ? m.r * 0.6 : m.r, 0, 6.283); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (!reduce && visible) raf = requestAnimationFrame(draw);
    };
    draw();
    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([e]) => {
      const was = visible; visible = e.isIntersecting;
      if (visible && !was && !reduce) raf = requestAnimationFrame(draw);
    }) : null;
    io?.observe(c);
    return () => { cancelAnimationFrame(raf); io?.disconnect(); };
  }, [kind, color, W, H, origin.x, origin.y]);
  return <canvas ref={ref} aria-hidden tabIndex={-1} className="lp2-motes pointer-events-none absolute inset-0" style={{ width: W, height: H }} />;
}

/** Big, soft patches of light and shade, different for every scene, so the ground never looks tiled. */
function patches(seed: number) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 7 }, () => {
    const dark = rnd() > 0.35;
    return `radial-gradient(ellipse ${20 + rnd() * 30}% ${25 + rnd() * 35}% at ${rnd() * 100}% ${rnd() * 100}%, rgba(${dark ? "0,0,0" : "255,240,220"},${dark ? 0.28 + rnd() * 0.25 : 0.05 + rnd() * 0.06}), transparent 70%)`;
  }).join(",");
}

// ---------- the component ----------

export function LootPreview({ items, background, onBackgroundChange, showHidden = false, alwaysBeams = true, onSelect, selectedKey, isLoading, emptyText = "No items to show yet.", compact, onRule, forceHidden = false, narrowBelow = 640 }: LootPreviewProps) {
  const saved = useMemo(() => {
    try { return JSON.parse(localStorage.getItem(OPTS) || "{}") as Record<string, boolean | string>; } catch { return {}; }
  }, []);
  const [bgLocal, setBgLocal] = useState((saved.bg as string) || "cave");
  const [extra, setExtra] = useState<{ file: string; name: string }[]>([]);
  const [hovered, setHovered] = useState<string | null>(null);
  const [altHeld, setAltHeld] = useState(false);
  const [opt, setOpt] = useState({
    beams: (saved.beams as boolean | undefined) ?? alwaysBeams,
    hidden: (saved.hidden as boolean | undefined) ?? showHidden,
    minimap: (saved.minimap as boolean | undefined) ?? true,
    sound: (saved.sound as boolean | undefined) ?? false,
  });
  const [mode, setMode] = useState<PreviewLayout>(saved.layout === "stacked" ? "stacked" : "pile");
  const [sizes, setSizes] = useState<Sizes>({});
  const labelEls = useRef(new Map<string, HTMLDivElement>());
  const setO = (p: Partial<typeof opt>) => {
    const next = { ...opt, ...p };
    setOpt(next);
    try { localStorage.setItem(OPTS, JSON.stringify({ ...next, bg: bgLocal, layout: mode })); } catch { /* private mode */ }
  };
  const switchLayout = () => {
    const next = mode === "pile" ? "stacked" : "pile";
    setMode(next);
    try { localStorage.setItem(OPTS, JSON.stringify({ ...opt, bg: bgLocal, layout: next })); } catch { /* private mode */ }
  };
  useEffect(() => { if (!compact) void loadExtraGrounds().then(setExtra); }, [compact]);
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
    // The label font loads when first used, so lay out again whenever a font finishes loading.
    const bump = () => setFontsReady((n) => n + 1);
    void document.fonts?.ready.then(bump);
    document.fonts?.addEventListener?.("loadingdone", bump);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => { ro?.disconnect(); document.fonts?.removeEventListener?.("loadingdone", bump); };
  }, []);
  // Labels at about the size they have in game next to a 1080p character; the scene grows if needed.
  // Phones: the pile's columns don't fit side by side, so the scene uses rows.
  const narrow = W > 0 && W < narrowBelow;
  const baseH = compact ? 260 : narrow ? 380 : 440;
  const used: PreviewLayout = narrow ? "stacked" : mode;
  const scale = compact ? 0.75 : narrow ? 0.62 : 0.72;

  const bgRaw = background ?? bgLocal;
  const bg = bgRaw === "mine" ? "cave" : bgRaw; // "mine" was the removed own-screenshot ground
  const pick = (k: string) => {
    if (onBackgroundChange) onBackgroundChange(k);
    else {
      setBgLocal(k);
      try { localStorage.setItem(OPTS, JSON.stringify({ ...opt, bg: k, layout: mode })); } catch { /* private mode */ }
    }
  };
  const photo = bg.startsWith("file:") ? `/img/grounds/${bg.slice(5)}` : null;
  const tex = photo ? "" : groundTile(bg);
  const fog = fogTile();
  const theme = BACKGROUNDS[bg] ?? BACKGROUNDS.cave;
  const revealHidden = opt.hidden || altHeld || forceHidden;
  // A small scene (the editor's frame): the pile starts below the minimap and the Alt chip instead of under them.
  const top = !compact && !narrow && W > 0 && W < 900 ? (opt.minimap ? 164 : 50) : 26;

  const tallest = useRef({ W: 0, h: 0 });
  const { placed, H } = useMemo(() => {
    if (!W) return { placed: [] as Placed[], H: baseH };
    const shown = items
      .filter((i) => revealHidden || !i.look.hide)
      .map((it) => ({ it, look: { ...it.look, text: it.look.text ?? (it.rarity ? RARITY_TEXT[it.rarity] : undefined) } as Style }));
    let h = baseH;
    let out = layout(shown, W, h, scale, used, sizes, top);
    // A layout that doesn't fit makes the scene taller.
    if (out.need > h) { h = Math.min(1400, Math.ceil(out.need)); out = layout(shown, W, h, scale, used, sizes, top); }
    // Once grown, the scene keeps its height at this width: growing and shrinking with every new pile
    // moved everything below it each time (layout shift). It starts over when the width changes.
    const kept = tallest.current;
    if (kept.W === W && kept.h > h) { h = kept.h; out = layout(shown, W, h, scale, used, sizes, top); }
    tallest.current = { W, h };
    return { placed: out.placed, H: h };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, W, baseH, scale, revealHidden, fontsReady, used, sizes, top]);
  // Measure the drawn labels; if any estimate was off, lay out again with the real sizes.
  useLayoutEffect(() => {
    let changed = false;
    const next: Sizes = { ...sizes };
    for (const p of placed) {
      const el = labelEls.current.get(p.it.key);
      if (!el || !el.offsetWidth) continue;
      const k = `${p.it.key}|${scale}|${p.look.size ?? ""}`;
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!next[k] || Math.abs(next[k].w - w) > 1 || Math.abs(next[k].h - h) > 1) { next[k] = { w, h }; changed = true; }
    }
    if (changed) setSizes(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placed]);
  const player = playerAt(W, H);
  const shade = useMemo(() => patches(hashSeed(bg + W)), [bg, W]);
  const iconItems = placed.filter((p) => p.look.icon && !p.look.hide);
  const lx = W ? (player.x / W) * 100 : 50, ly = H ? (player.y / H) * 100 : 60;
  // The minimap is centered on the player and zoomed so the drops fill it, like the game's overlay map.
  const MAP_W = 200, MAP_H = 120;
  const reach = Math.max(0, ...iconItems.map((p) => Math.max(Math.abs(p.dropX - player.x) / (MAP_W * 0.42), Math.abs(p.dropY - player.y) / (MAP_H * 0.4))));
  const zoom = reach > 0 ? Math.min(3, 1 / reach) : 1;

  const chip = (label: string, on: boolean, set: (v: boolean) => void, icon: React.ReactNode, title: string) => (
    <button type="button" aria-pressed={on} title={title} onClick={() => set(!on)}
      className={cx("lp2-chip inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition outline-focus-ring focus-visible:outline-2", on ? "lp2-chip-on" : "border-secondary text-tertiary hover:border-primary hover:text-secondary")}>
      <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{icon}</svg>
      {label}
    </button>
  );

  return (
    <div className="lp2 flex flex-col">
      <div ref={sceneRef} className={cx("lp2-scene relative w-full overflow-x-clip", compact ? "rounded-lg" : "rounded-t-lg")} style={{ height: H }} aria-busy={isLoading}
        onMouseLeave={() => setHovered(null)}>
        {/* Ground, light, mist and beams are clipped to the scene; labels and their cards are not. */}
        <div aria-hidden className={cx("absolute inset-0 overflow-hidden", compact ? "rounded-lg" : "rounded-t-lg")} style={{ backgroundColor: theme.base }}>
          <div className="lp2-ground" style={{
            backgroundImage: photo ? `url(${photo})` : tex ? `url(${tex})` : undefined,
            // The ground is scaled up 1.7 x 1.61 by its transform (.lp2-ground), so the tile is drawn that much smaller.
            backgroundSize: photo ? "cover" : compact ? `${420 / 1.7}px ${420 / 1.61}px` : `${560 / 1.7}px ${560 / 1.61}px`,
          }} />
          <div className="lp2-patches absolute inset-0" style={{ backgroundImage: shade }} />
          <div className="lp2-dark absolute inset-0" style={{ background: `radial-gradient(ellipse 42% 62% at ${lx}% ${ly}%, transparent 0%, rgba(0,0,0,.18) 50%, rgba(0,0,0,.6) 100%)` }} />
          <div className="lp2-torch absolute inset-0" style={{ background: `radial-gradient(ellipse 24% 34% at ${lx}% ${ly}%, rgba(${theme.light},.30), rgba(${theme.light},.08) 55%, transparent 80%)` }} />
          {placed.map((p) => (
            <span key={`s-${p.it.key}`} className="lp2-drop" style={{ left: p.dropX, top: p.dropY }} />
          ))}
          {placed.filter((p) => p.look.effect && !p.look.hide).map((p) => {
            // As in the game: a standing beam stays, a short ("Temp") beam flares as the item lands and
            // then goes. Pointing at a label shows its beam again. Beams off: only the pointed-at one.
            const mine = hovered === p.it.key;
            if (!opt.beams && !mine) return null;
            const temp = !!p.look.effect!.temp && !mine;
            const on = hovered ? mine : true;
            return <Beam key={`b-${p.it.key}-${temp}`} p={p} on={on} temp={temp} />;
          })}
          {fog && (
            <>
              <div className="lp2-fog lp2-fog-a" style={{ backgroundColor: `rgba(${theme.fog},${theme.fogAmount * 0.55})`, maskImage: `url(${fog})`, WebkitMaskImage: `url(${fog})` }} />
              <div className="lp2-fog lp2-fog-b" style={{ backgroundColor: `rgba(${theme.fog},${theme.fogAmount * 0.4})`, maskImage: `url(${fog})`, WebkitMaskImage: `url(${fog})` }} />
            </>
          )}
          {W > 0 && <Motes kind={theme.particles} color={theme.mote} W={W} H={H} origin={player} />}
          <div className="lp2-vignette absolute inset-0" />
        </div>
        <div aria-hidden className={cx("lp2-frame pointer-events-none absolute inset-0 z-10", compact ? "rounded-lg" : "rounded-t-lg")} />

        {isLoading && <p className="absolute inset-x-0 top-1/2 z-20 -translate-y-1/2 text-center text-sm text-secondary">{t(UI.preview.loading)}</p>}
        {!isLoading && W > 0 && placed.length === 0 && (
          <p className="absolute top-1/2 left-1/2 z-20 w-fit -translate-x-1/2 -translate-y-1/2 rounded-md bg-primary/80 px-3 py-2 text-sm text-secondary">{emptyText}</p>
        )}

        {!isLoading && placed.map((p) => (
          <div
            key={p.it.key}
            ref={(el) => { if (el) labelEls.current.set(p.it.key, el); else labelEls.current.delete(p.it.key); }}
            className={cx("lp2-label absolute z-10 flex w-max", hovered && hovered !== p.it.key && "lp2-dim", hovered === p.it.key && "z-30")}
            style={{ left: p.x, top: p.y, zIndex: hovered === p.it.key ? 40 : undefined }}
            onMouseEnter={() => {
              setHovered(p.it.key);
              if (opt.sound && p.look.sound && !p.look.hide) void import("@filter/sound").then((m) => m.playSound(p.look.sound!));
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
              info={{ ...(p.it.info ?? {}), hint: [p.look.sound && !p.look.hide ? t(UI.preview.clickSound) : "", onRule ? "Ctrl+click to see the rule" : ""].filter(Boolean).join(" · ") || undefined }}
              scale={scale}
              showHidden
              playSound
              onSelect={onSelect ? () => onSelect(p.it) : undefined}
              className={cx("lp2-face", p.look.hide && "lp2-hidden", selectedKey === p.it.key && "outline-2 outline-offset-2 outline-white")}
            />
          </div>
        ))}

        {opt.minimap && !compact && !narrow && placed.length > 0 && W > 0 && (
          <div aria-label="Minimap" role="img" className="lp2-minimap absolute top-3 right-3 z-20" style={{ width: MAP_W + 8, height: MAP_H + 8 }}>
            <div className="lp2-map-inner absolute inset-1 overflow-hidden" style={{ backgroundImage: `url(${minimapTile(bg)})` }}>
            <svg className="lp2-player absolute" width="14" height="16" viewBox="0 0 14 16" style={{ left: MAP_W / 2 - 7, top: MAP_H * 0.55 - 8 }} aria-hidden>
              <path d="M7 0 L13 15 L7 11 L1 15 Z" fill="#f4ead2" stroke="#1a1208" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
            {iconItems.map((p) => (
              <span key={`m-${p.it.key}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: MAP_W / 2 + (p.dropX - player.x) * zoom, top: MAP_H * 0.55 + (p.dropY - player.y) * zoom }}>
                <MinimapIcon icon={p.look.icon!} px={[15, 12, 9][p.look.icon!.size] ?? 12} />
              </span>
            ))}
            </div>
            <span className="lp2-map-name">{theme.name}</span>
          </div>
        )}
        {!compact && !narrow && (
          <div className="lp2-toolbar absolute top-3 left-3 z-20 flex items-center">
            <button type="button" onClick={switchLayout} title={mode === "pile" ? t(UI.preview.toRows) : t(UI.preview.toPile)}
              aria-label={mode === "pile" ? t(UI.preview.toRows) : t(UI.preview.toPile)}
              className="lp2-tool grid size-8 place-items-center outline-focus-ring focus-visible:outline-2">
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                {mode === "pile"
                  ? <><rect x="2" y="4" width="7" height="3" /><rect x="5" y="8" width="7" height="3" /><rect x="11" y="6" width="7" height="3" /><rect x="9" y="12" width="7" height="3" /></>
                  : <><rect x="2" y="4" width="16" height="3" /><rect x="4" y="9" width="12" height="3" /><rect x="6" y="14" width="8" height="3" /></>}
              </svg>
            </button>
            <span className={cx("lp2-alt px-2.5 text-xs font-semibold", revealHidden && "lp2-alt-on")}>
              {revealHidden ? t(items.some((i) => i.look.hide) ? UI.preview.showingHidden : UI.preview.noneHidden) : t(UI.preview.holdAlt)}
            </span>
          </div>
        )}
      </div>

      {!compact && (
        <div className="lp2-bar flex flex-col gap-3 rounded-b-lg p-3 md:flex-row md:items-center md:justify-between">
          {(onBackgroundChange !== undefined || background === undefined) && (
            <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Area">
              {Object.entries(BACKGROUNDS).map(([k, g]) => (
                <button key={k} type="button" role="radio" aria-checked={k === bg} onClick={() => pick(k)} title={g.name}
                  className={cx("lp2-tile relative h-12 w-20 overflow-hidden rounded-md border bg-cover bg-center outline-focus-ring focus-visible:outline-2", k === bg ? "lp2-tile-on" : "border-secondary")}
                  style={{ backgroundImage: `url(${groundTile(k, 160)})` }}>
                  <span className="lp2-tile-name absolute inset-x-0 bottom-0 px-1 pt-3 pb-0.5 text-center font-display text-xs leading-tight tracking-wide">{g.name}</span>
                </button>
              ))}
              {extra.map((g) => (
                <button key={g.file} type="button" role="radio" aria-checked={bg === `file:${g.file}`} onClick={() => pick(`file:${g.file}`)} title={g.name}
                  className={cx("lp2-tile relative h-12 w-20 overflow-hidden rounded-md border bg-cover bg-center outline-focus-ring focus-visible:outline-2", bg === `file:${g.file}` ? "lp2-tile-on" : "border-secondary")}
                  style={{ backgroundImage: `url(/img/grounds/${g.file})` }}>
                  <span className="lp2-tile-name absolute inset-x-0 bottom-0 px-1 pt-3 pb-0.5 text-center font-display text-xs leading-tight tracking-wide">{g.name}</span>
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2" role="group" aria-label="Preview options">
            {chip(t(UI.preview.beams), opt.beams, (v) => setO({ beams: v }), <><path d="M10 2v11" /><path d="M7 4v8M13 4v8" opacity=".5" /><ellipse cx="10" cy="15.5" rx="5" ry="1.8" /></>, t(UI.preview.beamsText))}
            {chip(t(UI.preview.hidden), opt.hidden, (v) => setO({ hidden: v }), <><path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z" /><circle cx="10" cy="10" r="2.2" /></>, t(UI.preview.hiddenText))}
            {chip(t(UI.preview.minimap), opt.minimap, (v) => setO({ minimap: v }), <><rect x="3" y="3" width="14" height="14" rx="2" /><path d="M10 6l2 4h-4z" /></>, t(UI.preview.minimapText))}
            {chip(t(UI.preview.sound), opt.sound, (v) => setO({ sound: v }), <><path d="M3 8h3l4-3v10l-4-3H3z" /><path d="M13 7.5a3.5 3.5 0 010 5M15 5.5a6.5 6.5 0 010 9" /></>, t(UI.preview.soundText))}
          </div>
        </div>
      )}
    </div>
  );
}
