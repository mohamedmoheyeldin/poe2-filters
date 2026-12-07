/** How a rule draws its label: read from a block's lines, and written back. */
import { findLine, keyword, tokens, type Block } from "./parse";

export type RGBA = [number, number, number, number];

export interface Sound {
  id: string; // 1..16 or a named sound (ShAlchemy ...)
  vol: number; // 0..300
  /** Played from where the item dropped (PlayAlertSoundPositional), not at the player. */
  positional?: boolean;
  /** The player's own sound file, next to the filter (CustomAlertSoundOptional): then id is ignored. */
  file?: string;
}
export interface Effect {
  color: string;
  temp: boolean;
}
export interface Icon {
  size: number; // 0 large .. 2 small
  color: string;
  shape: string;
}

/**
 * A label's look. In a style *change*, `undefined` keeps the filter's value and `null`
 * removes it (e.g. no beam).
 */
export interface Style {
  text?: RGBA | null;
  border?: RGBA | null;
  bg?: RGBA | null;
  size?: number | null;
  sound?: Sound | null;
  effect?: Effect | null;
  icon?: Icon | null;
  /** The game's own drop sound: true EnableDropSound, false DisableDropSound, null the game's default. */
  dropSound?: boolean | null;
  hide?: boolean;
}

export const COLORS = ["Red", "Green", "Blue", "Brown", "White", "Yellow", "Cyan", "Grey", "Orange", "Pink", "Purple"];
export const SHAPES = ["Circle", "Diamond", "Hexagon", "Square", "Star", "Triangle", "Cross", "Moon", "Raindrop", "Kite", "Pentagon", "UpsideDownHouse"];

/** In-game defaults when a rule sets no colour (for drawing previews). */
export const DEFAULT_TEXT: RGBA = [200, 200, 200, 255];
export const DEFAULT_BG: RGBA = [0, 0, 0, 240];
export const DEFAULT_SIZE = 32;

function rgba(t: string[]): RGBA | null {
  const n = t.slice(1, 5).map(Number);
  if (n.length < 3 || n.some((x) => !Number.isFinite(x))) return null;
  return [n[0], n[1], n[2], n.length > 3 ? n[3] : 255];
}

export function readStyle(b: Block): Style {
  const s: Style = { hide: b.action === "Hide" };
  for (const line of b.lines) {
    const t = tokens(line);
    switch (t[0]) {
      case "SetTextColor":
        s.text = rgba(t);
        break;
      case "SetBorderColor":
        s.border = rgba(t);
        break;
      case "SetBackgroundColor":
        s.bg = rgba(t);
        break;
      case "SetFontSize":
        s.size = Number(t[1]) || null;
        break;
      case "PlayAlertSound":
      case "PlayAlertSoundPositional":
        s.sound = { id: t[1] ?? "1", vol: t[2] !== undefined ? Number(t[2]) : 100, ...(t[0] === "PlayAlertSoundPositional" ? { positional: true } : {}) };
        break;
      case "CustomAlertSound":
      case "CustomAlertSoundOptional": {
        const m = /"([^"]+)"\s*(\d+)?/.exec(line);
        if (m) s.sound = { id: "file", vol: m[2] !== undefined ? Number(m[2]) : 100, file: m[1] };
        break;
      }
      case "EnableDropSound":
        s.dropSound = t[1] !== "False";
        break;
      case "DisableDropSound":
        s.dropSound = t[1] === "False";
        break;
      case "PlayEffect":
        s.effect = t[1] === "None" ? null : { color: t[1], temp: t[2] === "Temp" };
        break;
      case "MinimapIcon":
        s.icon = Number(t[1]) === -1 ? null : { size: Number(t[1]), color: t[2], shape: t[3] };
        break;
    }
  }
  return s;
}

const fmt = (c: RGBA) => `${c[0]} ${c[1]} ${c[2]} ${c[3]}`;

function setLine(b: Block, kws: string[], line: string | null): void {
  // Drop every line for these keywords, then add the new one where the first was.
  let at = -1;
  b.lines = b.lines.filter((l, i) => {
    if (!kws.includes(keyword(l))) return true;
    if (at < 0) at = i;
    return false;
  });
  if (line === null) return;
  if (at < 0) {
    // New style lines go before Continue (which must stay last by convention).
    const cont = findLine(b, "Continue");
    at = cont >= 0 ? cont : b.lines.length;
  } else {
    at = Math.min(at, b.lines.length);
  }
  b.lines.splice(at, 0, line);
}

export function applyStyle(b: Block, s: Style): void {
  if (s.hide !== undefined && b.action !== "Minimal") b.action = s.hide ? "Hide" : "Show";
  if (s.text !== undefined) setLine(b, ["SetTextColor"], s.text && `SetTextColor ${fmt(s.text)}`);
  if (s.border !== undefined) setLine(b, ["SetBorderColor"], s.border && `SetBorderColor ${fmt(s.border)}`);
  if (s.bg !== undefined) setLine(b, ["SetBackgroundColor"], s.bg && `SetBackgroundColor ${fmt(s.bg)}`);
  if (s.size !== undefined) setLine(b, ["SetFontSize"], s.size ? `SetFontSize ${Math.round(s.size)}` : null);
  if (s.sound !== undefined) {
    setLine(
      b,
      ["PlayAlertSound", "PlayAlertSoundPositional", "CustomAlertSound", "CustomAlertSoundOptional"],
      s.sound && soundLine(s.sound),
    );
  }
  if (s.dropSound !== undefined) setLine(b, ["EnableDropSound", "DisableDropSound"], s.dropSound === null ? null : s.dropSound ? "EnableDropSound" : "DisableDropSound");
  if (s.effect !== undefined) setLine(b, ["PlayEffect"], s.effect && `PlayEffect ${s.effect.color}${s.effect.temp ? " Temp" : ""}`);
  if (s.icon !== undefined) setLine(b, ["MinimapIcon"], s.icon && `MinimapIcon ${s.icon.size} ${s.icon.color} ${s.icon.shape}`);
}

/** A safe sound file name: no quotes or line breaks, a sound extension, at most 120 characters. */
export function cleanSoundFile(f: string): string | null {
  const v = f.replace(/["\r\n]/g, "").trim().slice(0, 120);
  return /\.(mp3|wav|ogg)$/i.test(v) ? v : null;
}

function soundLine(x: Sound): string {
  const vol = Math.max(0, Math.min(300, Math.round(x.vol)));
  const file = x.file ? cleanSoundFile(x.file) : null;
  // Optional: the filter still loads when the player doesn't have the file.
  if (file) return `CustomAlertSoundOptional "${file}" ${vol}`;
  return `${x.positional ? "PlayAlertSoundPositional" : "PlayAlertSound"} ${x.id} ${vol}`;
}

/** Style lines for a new rule (custom rules). */
export function styleLines(s: Style): string[] {
  const b: Block = { kind: "block", action: "Show", rest: "", type: null, tier: null, lines: [], indent: "\t" };
  applyStyle(b, s);
  return b.lines;
}
