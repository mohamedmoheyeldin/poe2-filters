/** How a rule draws its label: read from a block's lines, and written back. */
import { findLine, keyword, tokens, type Block } from "./parse";

export type RGBA = [number, number, number, number];

export interface Sound {
  id: string; // 1..16 or a named sound (ShAlchemy ...)
  vol: number; // 0..300
  /** Played from where the item dropped (PlayAlertSoundPositional), not at the player. */
  positional?: boolean;
  /**
   * A sound file next to the filter (CustomAlertSoundOptional): one of our sound library's files or
   * the player's own. Several files split by ";" play one at random. When id is a game alert
   * (1-16), that alert is written too and plays whenever the file isn't there (consoles, or a
   * player without the sound pack). id "file" means the file alone.
   */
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
  /**
   * The game's drop sound when this rule also plays an alert: false DisableDropSoundIfAlertSound
   * (the alert plays alone, clean), true EnableDropSoundIfAlertSound, null the game's default.
   */
  dropSoundIfAlert?: boolean | null;
  hide?: boolean;
}

export const COLORS = ["Red", "Green", "Blue", "Brown", "White", "Yellow", "Cyan", "Grey", "Orange", "Pink", "Purple"];
export const SHAPES = ["Circle", "Diamond", "Hexagon", "Square", "Star", "Triangle", "Cross", "Moon", "Raindrop", "Kite", "Pentagon", "UpsideDownHouse"];

/** In-game defaults when a rule sets no color (for drawing previews). */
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
      case "PlayAlertSoundPositional": {
        if (t[1] === "None") break;
        const file = s.sound?.file;
        s.sound = { id: t[1] ?? "1", vol: t[2] !== undefined ? Number(t[2]) : 100, ...(t[0] === "PlayAlertSoundPositional" ? { positional: true } : {}), ...(file ? { file } : {}) };
        break;
      }
      case "CustomAlertSound":
      case "CustomAlertSoundOptional": {
        const m = /"([^"]+)"\s*(\d+)?/.exec(line);
        if (m && m[1] !== "None") {
          const vol = m[2] !== undefined ? Number(m[2]) : 100;
          // Next to a game alert, the file plays in its place and the alert is the fallback.
          s.sound = s.sound && s.sound.id !== "file" ? { ...s.sound, file: m[1] } : { id: "file", vol, file: m[1] };
        }
        break;
      }
      case "EnableDropSoundIfAlertSound":
        s.dropSoundIfAlert = t[1] !== "False";
        break;
      case "DisableDropSoundIfAlertSound":
        s.dropSoundIfAlert = t[1] === "False";
        break;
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
    const kws = ["PlayAlertSound", "PlayAlertSoundPositional", "CustomAlertSound", "CustomAlertSoundOptional"];
    const lines = s.sound ? soundLines(s.sound) : [];
    setLine(b, kws, lines[0] ?? null);
    // A second line (the sound file next to its game-alert fallback) goes right after the first.
    if (lines[1]) b.lines.splice(b.lines.indexOf(lines[0]) + 1, 0, lines[1]);
  }
  if (s.dropSound !== undefined) setLine(b, ["EnableDropSound", "DisableDropSound"], s.dropSound === null ? null : s.dropSound ? "EnableDropSound" : "DisableDropSound");
  if (s.dropSoundIfAlert !== undefined) setLine(b, ["EnableDropSoundIfAlertSound", "DisableDropSoundIfAlertSound"], s.dropSoundIfAlert === null ? null : s.dropSoundIfAlert ? "EnableDropSoundIfAlertSound" : "DisableDropSoundIfAlertSound");
  if (s.effect !== undefined) setLine(b, ["PlayEffect"], s.effect && `PlayEffect ${s.effect.color}${s.effect.temp ? " Temp" : ""}`);
  if (s.icon !== undefined) setLine(b, ["MinimapIcon"], s.icon && `MinimapIcon ${s.icon.size} ${s.icon.color} ${s.icon.shape}`);
}

/**
 * A safe sound file name: no quotes or line breaks, a sound extension, at most 120 characters.
 * Several files split by ";" (the game picks one at random) are each checked.
 */
export function cleanSoundFile(f: string): string | null {
  const parts = f.replace(/["\r\n]/g, "").split(";").map((x) => x.trim()).filter(Boolean);
  if (!parts.length || parts.some((x) => !/\.(mp3|wav|ogg)$/i.test(x))) return null;
  const v = parts.join(";");
  return v.length <= 240 && parts.every((x) => x.length <= 120) ? v : null;
}

const GAME_ALERT = /^([1-9]|1[0-6])$/;

/** The lines a sound writes: the game alert first, then the sound file that plays in its place when present. */
export function soundLines(x: Sound): string[] {
  const vol = Math.max(0, Math.min(300, Math.round(x.vol)));
  const file = x.file ? cleanSoundFile(x.file) : null;
  const alert = GAME_ALERT.test(x.id) || !file ? `${x.positional ? "PlayAlertSoundPositional" : "PlayAlertSound"} ${x.id} ${vol}` : null;
  // Optional: the filter still loads when the player doesn't have the file, and the alert plays.
  const custom = file ? `CustomAlertSoundOptional "${file}" ${vol}` : null;
  return [alert, custom].filter((l): l is string => !!l);
}

/** Style lines for a new rule (custom rules). */
export function styleLines(s: Style): string[] {
  const b: Block = { kind: "block", action: "Show", rest: "", type: null, tier: null, lines: [], indent: "\t" };
  applyStyle(b, s);
  return b.lines;
}
