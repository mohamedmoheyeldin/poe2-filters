/** Draws item labels the way the game does: colours, size, border, beam and minimap icon. */
import { DEFAULT_BG, DEFAULT_TEXT, type Icon, type Style } from "../filter/style";
import { EFFECT_CSS, fromHex, ICON_PATH, labelPx, rgbaCss, toHex } from "../filter/look";
import { h } from "./dom";

export { EFFECT_CSS };
export const css = rgbaCss;
export const hex = toHex;
export { fromHex };
export const px = labelPx;
const SHAPE_PATH = ICON_PATH;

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
