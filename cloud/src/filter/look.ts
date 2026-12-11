/**
 * How a label looks on screen, without any UI framework: colors, font size, beam and minimap
 * icon shapes. Shared by the website (React), the editor and the desktop app so a filter looks
 * identical everywhere.
 */
import { DEFAULT_BG, DEFAULT_SIZE, DEFAULT_TEXT, type RGBA, type Style } from "./style";

/** Beam / icon color names -> screen colors (close to the game's). */
export const EFFECT_CSS: Record<string, string> = {
  Red: "#ff4a3d", Green: "#5be36b", Blue: "#4f8dff", Brown: "#b06a35", White: "#f4f4f4", Yellow: "#ffe14d",
  Cyan: "#4ff0ff", Grey: "#9a9a9a", Orange: "#ff9a3b", Pink: "#ff6ad5", Purple: "#b874ff",
};

export const rgbaCss = (c: RGBA | null | undefined, fallback: RGBA | null = null): string => {
  const x = c ?? fallback;
  return x ? `rgba(${x[0]}, ${x[1]}, ${x[2]}, ${(x[3] ?? 255) / 255})` : "transparent";
};

export const toHex = (c: RGBA | null | undefined) =>
  c ? `#${c.slice(0, 3).map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}` : "#000000";

export const fromHex = (s: string, a = 255): RGBA => [Number.parseInt(s.slice(1, 3), 16), Number.parseInt(s.slice(3, 5), 16), Number.parseInt(s.slice(5, 7), 16), a];

/** Game font size (1-45) -> CSS pixels at scale 1. */
export const labelPx = (size: number | null | undefined, scale = 1) => Math.round((8 + Math.max(1, Math.min(45, size ?? DEFAULT_SIZE)) * 0.32) * scale);

/** SVG path (10x10 box) per minimap icon shape. */
export const ICON_PATH: Record<string, string> = {
  Circle: "M5 1a4 4 0 1 0 0.01 0Z",
  Diamond: "M5 0.5 9.5 5 5 9.5 0.5 5Z",
  Hexagon: "M2.5 1h5L10 5 7.5 9h-5L0 5Z",
  Square: "M1 1h8v8H1Z",
  Star: "M5 0.3 6.3 3.6 9.8 3.8 7.1 6 8 9.5 5 7.6 2 9.5 2.9 6 0.2 3.8 3.7 3.6Z",
  Triangle: "M5 0.5 9.6 9H0.4Z",
  Cross: "M3.5 0.5h3v3h3v3h-3v3h-3v-3h-3v-3h3Z",
  Moon: "M6.5 0.6a4.6 4.6 0 1 0 2.9 7.6A4 4 0 0 1 6.5 0.6Z",
  Raindrop: "M5 0.4C6.8 3.2 8.6 5 8.6 6.4a3.6 3.6 0 0 1-7.2 0C1.4 5 3.2 3.2 5 0.4Z",
  Kite: "M5 0.3 8.6 4 5 9.7 1.4 4Z",
  Pentagon: "M5 0.4 9.6 3.8 7.8 9.4H2.2L0.4 3.8Z",
  UpsideDownHouse: "M1 1h8v4.5L5 9.5 1 5.5Z",
};

/** Everything needed to draw a label, as plain values. */
export function labelLook(s: Style, scale = 1) {
  const hasBorder = !!s.border && (s.border[3] ?? 255) > 0;
  return {
    color: rgbaCss(s.text, DEFAULT_TEXT),
    background: rgbaCss(s.bg, DEFAULT_BG),
    borderColor: hasBorder ? rgbaCss(s.border) : "transparent",
    hasBorder,
    fontPx: labelPx(s.size, scale),
    beam: s.effect && !s.hide ? { color: EFFECT_CSS[s.effect.color] ?? "#fff", temp: s.effect.temp } : null,
    icon: s.icon ? { path: ICON_PATH[s.icon.shape] ?? ICON_PATH.Circle, color: EFFECT_CSS[s.icon.color] ?? "#fff", px: Math.max(10, labelPx(s.size, scale) - 2 - s.icon.size * 2) } : null,
    hidden: !!s.hide,
  };
}

/** Plain-language look, for screen readers and color-blind players ("red beam, star icon"). */
export function describeLook(s: Style): string {
  const parts: string[] = [];
  if (s.hide) parts.push("hidden");
  if (s.size) parts.push(`size ${s.size}`);
  if (s.effect) parts.push(`${s.effect.color.toLowerCase()} ${s.effect.temp ? "short " : ""}beam`);
  if (s.icon) parts.push(`${s.icon.color.toLowerCase()} ${s.icon.shape.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()} map icon`);
  if (s.sound) parts.push(s.sound.file ? `own sound file ${s.sound.file}` : `${s.sound.positional ? "3D " : ""}sound ${s.sound.id}`);
  if (s.dropSound === false) parts.push("no drop sound");
  return parts.join(", ") || "plain label";
}
