/** Draws item labels the way the game does: colours, size, border, beam and minimap icon. */
import { DEFAULT_BG, DEFAULT_SIZE, DEFAULT_TEXT, type Icon, type RGBA, type Style } from "../filter/style";
import { h } from "./dom";

export const EFFECT_CSS: Record<string, string> = {
  Red: "#ff4a3d", Green: "#5be36b", Blue: "#4f8dff", Brown: "#b06a35", White: "#f4f4f4", Yellow: "#ffe14d",
  Cyan: "#4ff0ff", Grey: "#9a9a9a", Orange: "#ff9a3b", Pink: "#ff6ad5", Purple: "#b874ff",
};

export const css = (c: RGBA | null | undefined, fallback: RGBA | null = null): string => {
  const x = c ?? fallback;
  return x ? `rgba(${x[0]}, ${x[1]}, ${x[2]}, ${(x[3] ?? 255) / 255})` : "transparent";
};

export const hex = (c: RGBA | null | undefined) =>
  c ? `#${c.slice(0, 3).map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}` : "#000000";

export const fromHex = (s: string, a = 255): RGBA => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), a];

/** Game font size (1-45) -> CSS pixels. */
export const px = (size: number | null | undefined, scale = 1) => Math.round((8 + Math.max(1, Math.min(45, size ?? DEFAULT_SIZE)) * 0.32) * scale);

const SHAPE_PATH: Record<string, string> = {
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

export function iconEl(icon: Icon, sizePx = 14): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 10 10");
  svg.setAttribute("width", String(sizePx));
  svg.setAttribute("height", String(sizePx));
  svg.setAttribute("class", "mm-icon");
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", SHAPE_PATH[icon.shape] ?? SHAPE_PATH.Circle);
  p.setAttribute("fill", EFFECT_CSS[icon.color] ?? "#fff");
  p.setAttribute("stroke", "#000");
  p.setAttribute("stroke-width", "0.6");
  svg.append(p);
  return svg;
}

export interface LabelOpts {
  scale?: number;
  beam?: boolean; // draw the light beam above
  icon?: boolean; // show the minimap icon next to the label
  showHidden?: boolean;
  onClick?: () => void;
  title?: string;
}

export function labelEl(text: string, s: Style, o: LabelOpts = {}): HTMLElement {
  const lab = h("span", {
    class: `lbl${s.hide ? " is-hidden" : ""}${o.onClick ? " clickable" : ""}`,
    title: o.title,
    onclick: o.onClick,
    style: {
      color: css(s.text, DEFAULT_TEXT),
      backgroundColor: css(s.bg, DEFAULT_BG),
      borderColor: css(s.border, null),
      borderStyle: s.border && (s.border[3] ?? 255) > 0 ? "solid" : "none",
      fontSize: `${px(s.size, o.scale)}px`,
    },
  });
  if (o.icon !== false && s.icon) lab.append(iconEl(s.icon, Math.max(10, px(s.size, o.scale) - 2 - s.icon.size * 2)));
  lab.append(h("span", { text }));
  if (o.beam && s.effect && !s.hide) {
    lab.append(h("span", { class: `beam${s.effect.temp ? " temp" : ""}`, style: { background: `linear-gradient(to top, ${EFFECT_CSS[s.effect.color] ?? "#fff"}, transparent)` } }));
  }
  if (s.hide && !o.showHidden) lab.hidden = true;
  return lab;
}
