/**
 * LootPreview: a patch of ground after a fight, with the loot lying next to the player the way the
 * game shows it. Two layouts: "pile" (labels stacked in tight columns on both sides of the player,
 * like the game pushes them apart) and "stacked" (centred rows). Light beams fall from the top of
 * the scene onto every label that has one, and a minimap shows the map icons. Hover a label for the rule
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
 * Pile: columns of labels touching each other, alternating right and left of the player, the most
 * important at the top of the first columns. Stacked: centred rows. Returns the height it needs.
 */
function layout(items: { it: PreviewItem; look: Style }[], W: number, H: number, scale: number, mode: PreviewLayout, sizes: Sizes): { placed: Placed[]; need: number } {
  let s = hashSeed(items.map((i) => i.it.key).join("|"));
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const sorted = items.map((x, i) => ({ ...x, i, ...measure(x.it, x.look, scale, sizes) })).sort((a, b) => weight(b.look) - weight(a.look) || a.i - b.i);
  const placed: Placed[] = [];
  const gap = 2;
  const top = 26; // room for the beams' origin above the first row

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
        placed.push({ it: r.it, look: r.look, x, y: y + (rh - r.h) / 2, dropX: x + r.w / 2, dropY: y + rh / 2, w: r.w, h: r.h, font: r.font });
        x += r.w + 6;
      }
      y += rh + 6;
    }
    return { placed, need: y + 40 };
  }

  // Pile: as many rows per column as fit between the top margin and the bottom of the scene.
  const p = playerAt(W, H);
  const rowH = sorted.length ? Math.max(...sorted.map((x) => x.h)) + gap : 20;
  // Short columns, like the game's piles: about sqrt(n) rows, never more than fit the scene.
  const fit = Math.max(3, Math.floor((H - top - 24) / rowH));
  const perCol = Math.min(fit, Math.max(5, Math.ceil(Math.sqrt(sorted.length * 1.6))));
  const cols: (typeof sorted)[] = [];
  sorted.forEach((x, i) => (cols[Math.floor(i / perCol)] ??= []).push(x));
  let right = p.x + 16;
  let left = p.x - 16;
  let need = 0;
  cols.forEach((col, c) => {
    const colW = Math.max(...col.map((x) => x.w));
    const onRight = c % 2 === 0;
    const height = col.reduce((t, x) => t + x.h + gap, -gap);
    // The stack is centred a little above the player, with a small natural offset per column.
    let y = Math.min(H - height - 12, Math.max(top, p.y - height / 2 - 18 + (rnd() - 0.5) * 18));
    for (const x of col) {
      // Right-hand columns line up on their left edge, left-hand columns on their right edge.
      const lx = onRight ? right : left - x.w;
      placed.push({ it: x.it, look: x.look, x: lx, y, dropX: lx + x.w / 2, dropY: y + x.h / 2, w: x.w, h: x.h, font: x.font });
      y += x.h + gap;
    }
    need = Math.max(need, y + 12);
    if (onRight) right += colW + 6;
    else left -= colW + 6;
  });
  // Too wide for the scene: shift the whole pile back inside.
  const minX = Math.min(...placed.map((q) => q.x), 4);
  const maxX = Math.max(...placed.map((q) => q.x + q.w), W - 4);
  const shift = minX < 4 ? 4 - minX : maxX > W - 4 ? W - 4 - maxX : 0;
  if (shift) for (const q of placed) { q.x += shift; q.dropX += shift; }
  return { placed, need };
}

// ---------- beams ----------

function Beam({ p, on, H, temp }: { p: Placed; on: boolean; H: number; temp: boolean }) {
  const color = EFFECT_CSS[p.look.effect!.color] ?? "#ffffff";
  const height = temp ? Math.min(p.dropY, H * 0.35) : p.dropY;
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

// ---------- the player: our own simple hooded figure, so the pile has someone to lie next to ----------

function PlayerFigure({ x, y }: { x: number; y: number }) {
  return (
    <svg aria-hidden className="lp2-figure absolute" width="34" height="62" viewBox="0 0 34 62" style={{ left: x - 17, top: y - 52 }}>
      <ellipse cx="17" cy="58" rx="15" ry="4" fill="rgba(0,0,0,.6)" />
      <path d="M17 4c-5 0-8 4-8 9 0 3 1 5 2 6-4 2-7 7-8 14l-1 12 5 1 2 11h5l2-11 2 11h5l2-11 5-1-1-12c-1-7-4-12-8-14 1-1 2-3 2-6 0-5-3-9-8-9z" fill="#1c1611" stroke="#5a4428" strokeWidth="1" />
      <path d="M12 12c1-4 3-6 5-6s4 2 5 6" fill="none" stroke="#7a5c34" strokeWidth="1" />
    </svg>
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
    glow: (saved.glow as boolean | undefined) ?? true,
  });
  const [mode, setMode] = useState<PreviewLayout>(saved.layout === "stacked" ? "stacked" : "pile");
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null);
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
  // Labels at about the size they have in game next to a 1080p character; the scene grows if needed.
  const baseH = compact ? 260 : W < 640 ? 380 : 440;
  // Phones: the pile's columns don't fit side by side, so the scene uses rows.
  const narrow = W > 0 && W < 640;
  const used: PreviewLayout = narrow ? "stacked" : mode;
  const scale = compact ? 0.75 : W < 640 ? 0.62 : 0.72;

  const bg = background ?? bgLocal;
  const pick = (k: string) => {
    if (onBackgroundChange) onBackgroundChange(k);
    else {
      setBgLocal(k);
      try { localStorage.setItem(OPTS, JSON.stringify({ ...opt, bg: k, layout: mode })); } catch { /* private mode */ }
    }
  };
  const photo = bg === "mine" ? mine : bg.startsWith("file:") ? `/img/grounds/${bg.slice(5)}` : null;
  const tex = useMemo(() => (photo ? "" : groundTexture(bg)), [bg, photo]);
  const revealHidden = opt.hidden || altHeld || forceHidden;

  const { placed, H } = useMemo(() => {
    if (!W) return { placed: [] as Placed[], H: baseH };
    const shown = items
      .filter((i) => revealHidden || !i.look.hide)
      .map((it) => ({ it, look: { ...it.look, text: it.look.text ?? (it.rarity ? RARITY_TEXT[it.rarity] : undefined) } as Style }));
    let h = baseH;
    let out = layout(shown, W, h, scale, used, sizes);
    // Stacked rows that don't fit make the scene taller (the pile adds columns instead).
    if (out.need > h) { h = Math.min(1400, Math.ceil(out.need)); out = layout(shown, W, h, scale, used, sizes); }
    return { placed: out.placed, H: h };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, W, baseH, scale, revealHidden, fontsReady, used, sizes]);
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
  const near = (p: Placed) => !!mouse && opt.glow && Math.hypot(mouse.x - (p.x + p.w / 2), mouse.y - (p.y + p.h / 2)) < 110;

  const thumb = (k: string, name: string, img: string, on: boolean, click: () => void) => (
    <button key={k} type="button" role="radio" aria-checked={on} onClick={click}
      className={cx("lp2-tile flex w-28 flex-col items-stretch gap-1 rounded-md border p-1.5 text-center outline-focus-ring transition focus-visible:outline-2", on ? "border-brand bg-brand-primary/10" : "border-secondary bg-secondary hover:border-primary")}>
      <span className="block h-14 rounded-sm bg-cover bg-center" style={{ backgroundImage: `url(${img})` }} />
      <span className={cx("font-display text-xs tracking-wide", on ? "text-brand-secondary" : "text-tertiary")}>{name}</span>
    </button>
  );
  const box = (label: string, on: boolean, set: (v: boolean) => void) => (
    <label className="inline-flex cursor-pointer items-center gap-2"><input type="checkbox" className="accent-[var(--color-brand-500)]" checked={on} onChange={(e) => set(e.target.checked)} />{label}</label>
  );
  const iconItems = placed.filter((p) => p.look.icon && !p.look.hide);

  return (
    <div className="flex flex-col gap-3">
      <div ref={sceneRef} className="lp2-scene relative w-full overflow-x-clip rounded-lg border border-secondary" style={{ height: H }} aria-busy={isLoading}
        onMouseLeave={() => { setHovered(null); setMouse(null); }}
        onMouseMove={(e) => { if (!opt.glow) return; const r = e.currentTarget.getBoundingClientRect(); setMouse({ x: e.clientX - r.left, y: e.clientY - r.top }); }}>
        {/* Ground, light and beams are clipped to the scene; labels and their cards are not. */}
        <div aria-hidden className="absolute inset-0 overflow-hidden rounded-lg"
          style={{
            backgroundImage: photo ? `url(${photo})` : tex ? `url(${tex})` : undefined,
            backgroundColor: (BACKGROUNDS[bg] ?? BACKGROUNDS.cave).base,
            backgroundSize: photo ? "cover" : "512px",
            backgroundPosition: "center",
          }}>
          <div className="lp2-light absolute inset-0" />
          {used === "pile" && <PlayerFigure x={player.x} y={player.y} />}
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
            ref={(el) => { if (el) labelEls.current.set(p.it.key, el); else labelEls.current.delete(p.it.key); }}
            className={cx("lp2-label absolute flex", hovered && hovered !== p.it.key && "lp2-dim", hovered === p.it.key && "z-30", near(p) && "lp2-near")}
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
          <div aria-label="Minimap" role="img" className="lp2-minimap absolute top-3 right-3 z-20" style={{ width: narrow ? 110 : 210, height: Math.round(((narrow ? 110 : 210) * H) / W) + 14 }}>
            <span className="lp2-player" />
            {iconItems.map((p) => (
              <span key={`m-${p.it.key}`} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${(p.dropX / W) * 100}%`, top: `${(p.dropY / H) * 100}%` }}>
                <MinimapIcon icon={p.look.icon!} px={[15, 12, 9][p.look.icon!.size] ?? 12} />
              </span>
            ))}
          </div>
        )}
        {!compact && (
          <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
            {!narrow && <button type="button" onClick={switchLayout} title={mode === "pile" ? "Switch to stacked layout" : "Switch to pile layout"}
              aria-label={mode === "pile" ? "Switch to stacked layout" : "Switch to pile layout"}
              className="group relative grid size-8 place-items-center rounded-md border border-primary bg-primary/80 text-secondary outline-focus-ring hover:border-brand hover:text-primary focus-visible:outline-2">
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                {mode === "pile"
                  ? <><rect x="2" y="4" width="7" height="3" /><rect x="2" y="9" width="7" height="3" /><rect x="11" y="6" width="7" height="3" /><rect x="11" y="11" width="7" height="3" /></>
                  : <><rect x="2" y="4" width="16" height="3" /><rect x="4" y="9" width="12" height="3" /><rect x="6" y="14" width="8" height="3" /></>}
              </svg>
              <span className="pointer-events-none absolute top-full left-0 mt-1 hidden rounded-md bg-primary px-2 py-1 text-xs whitespace-nowrap text-secondary shadow-lg group-hover:block group-focus-visible:block">
                {mode === "pile" ? "Switch to stacked layout" : "Switch to pile layout"}
              </span>
            </button>}
            <span className={cx("rounded-md border px-2 py-1 text-xs font-semibold transition", revealHidden ? "border-brand bg-brand-solid text-white" : "border-primary bg-primary/70 text-tertiary")}>
              {revealHidden ? "Showing hidden items" : "Hold Alt"}
            </span>
          </div>
        )}
      </div>

      {!compact && (
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-secondary">
          {box("Always show beams", opt.beams, (v) => setO({ beams: v }))}
          {box("Show hidden items", opt.hidden, (v) => setO({ hidden: v }))}
          {box("Minimap", opt.minimap, (v) => setO({ minimap: v }))}
          {box("Alert sounds on hover", opt.sound, (v) => setO({ sound: v }))}
          {box("Proximity label glow", opt.glow, (v) => setO({ glow: v }))}
        </div>
      )}
      {!compact && (onBackgroundChange !== undefined || background === undefined) && (
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Preview background">
          {Object.entries(BACKGROUNDS).map(([k, g]) => thumb(k, g.name, groundTexture(k), k === bg, () => pick(k)))}
          {extra.map((g) => thumb(`file:${g.file}`, g.name, `/img/grounds/${g.file}`, bg === `file:${g.file}`, () => pick(`file:${g.file}`)))}
          {mine && thumb("mine", "My screenshot", mine, bg === "mine", () => pick("mine"))}
          <button type="button" onClick={() => fileRef.current?.click()} className="flex h-[88px] w-28 items-center justify-center rounded-md border border-dashed border-primary px-2 text-xs font-semibold text-secondary hover:border-brand hover:text-primary">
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

    </div>
  );
}
