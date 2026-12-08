/**
 * The hover card shown on every label in the editor (preview, presets strip, tier lists, cosmetic,
 * rules): item, the rule that decides it, its beam, icon and sound, and what clicking does.
 * Same content as the website's React hover card.
 */
import type { Block } from "../filter/parse";
import { EFFECT_CSS } from "../filter/look";
import { playAlert } from "../filter/sound";
import type { Style } from "../filter/style";
import { tierName, typeTitles } from "../filter/summary";
import { h } from "./dom";
import { iconEl } from "./label";
import { S } from "./state";
import { showLine } from "./views/output";
import { wikiUrl } from "./find";
import { publicFetch } from "../shared/public-fetch";

let titles: Map<string, string> | null = null;
let titlesFor: unknown = null;
function sectionTitle(type: string): string {
  if (titlesFor !== S.out.nodes) {
    titles = typeTitles(S.out.nodes);
    titlesFor = S.out.nodes;
  }
  return titles?.get(type) ?? type;
}

export function ruleWords(b: Block | null): string {
  if (!b) return "No rule matched: shown plainly";
  const verb = b.action === "Hide" ? "Hidden by" : "Shown by";
  if (b.type === "custom") return `${verb} your custom rule`;
  if (!b.type) return `${verb} a hand-written rule`;
  return `${verb} ${sectionTitle(b.type)}${b.tier ? `, ${tierName(b.tier)}` : ""}`;
}

/**
 * GGG's item pictures for the cards: hotlinked from web.poecdn.com by the paths GGG's own trade data
 * lists (GET /api/icons, art/icons.ts), never copied. Display only, on the website; a .filter can't carry images.
 */
let art: { host: string; items: Record<string, string> } | null = null;
let artAsked = false;
function artFor(name: string): HTMLElement | null {
  if (!artAsked) {
    artAsked = true;
    publicFetch("/api/icons").then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j && j.host === "https://web.poecdn.com" && j.items) art = j; }).catch(() => {});
  }
  const n = name.replace(/^\d+x /, "");
  const path = art?.items[n] ?? (/ Gold$/.test(n) ? art?.items.Gold : undefined);
  if (!art || !path) return null;
  const img = h("img", { class: "lp-card-art", attrs: { src: art.host + path, alt: "", width: "48", height: "48", loading: "lazy", referrerpolicy: "no-referrer" } }) as HTMLImageElement;
  img.addEventListener("error", () => img.remove());
  return img;
}

export function card(title: string, sub: string, rule: string, s: Style, hint: string): HTMLElement {
  return h("div", { class: "lp-card", attrs: { role: "tooltip" } },
    artFor(title),
    h("div", { class: "lp-card-title", text: title }),
    sub ? h("div", { class: "lp-card-sub", text: sub }) : null,
    h("div", { class: `lp-card-rule${s.hide ? " bad" : ""}`, text: rule }),
    h("div", { class: "lp-card-look" },
      s.effect ? h("span", {}, h("i", { class: "dot", style: { background: EFFECT_CSS[s.effect.color] } }), `${s.effect.color} ${s.effect.temp ? "short beam" : "beam"}`) : h("span", { text: "No beam" }),
      s.icon ? h("span", {}, iconEl(s.icon, 12), ` ${s.icon.shape.replace(/([a-z])([A-Z])/g, "$1 $2")} icon`) : h("span", { text: "No map icon" }),
      h("span", { text: s.sound ? (s.sound.file ? `Your sound: ${s.sound.file}` : `${s.sound.positional ? "3D sound" : "Sound"} ${s.sound.id}`) : "No sound" }),
      s.size ? h("span", { text: `Size ${s.size}` }) : null),
    hint ? h("div", { class: "lp-card-hint", text: hint }) : null);
}

/**
 * Wrap a label so it shows the card on hover / keyboard focus. Click plays the sound (unless the
 * caller handles clicks), Ctrl+click jumps to the rule in the Filter Output.
 */
export function withCard(label: HTMLElement, opts: { title: string; sub?: string; block: Block | null; nodeIndex?: number | null; style: Style; clickSound?: boolean }): HTMLElement {
  const index = opts.nodeIndex ?? (opts.block ? S.out.nodes.indexOf(opts.block) : -1);
  const canJump = index !== null && index >= 0;
  const wiki = /^[A-Z][\w' -]+$/.test(opts.title) && opts.title !== "Example";
  const hint = [opts.clickSound !== false && opts.style.sound && !opts.style.hide ? "Click: hear its sound" : "", canJump ? "Ctrl+click: go to the rule" : "", wiki ? "Alt+click: open in the wiki" : ""].filter(Boolean).join(" · ");
  const wrap = h("span", { class: "hc", attrs: { tabindex: "0" } }, label, card(opts.title, opts.sub ?? "", ruleWords(opts.block), opts.style, hint));
  wrap.addEventListener("click", (e) => {
    if (e.altKey && wiki) {
      e.preventDefault();
      e.stopPropagation();
      window.open(wikiUrl(opts.title), "_blank", "noopener");
      return;
    }
    if ((e.ctrlKey || e.metaKey) && canJump) {
      e.preventDefault();
      e.stopPropagation();
      showLine(S.out.lineOf[index as number]);
      return;
    }
    if (opts.clickSound !== false && opts.style.sound && !opts.style.hide) playAlert(opts.style.sound.id, opts.style.sound.vol);
  });
  return wrap;
}
