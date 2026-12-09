/**
 * First visit to the editor: three quick questions (where you are in the game, class, look), then
 * a recommended filter opens in the Preview. Skippable; never shown again once answered or skipped.
 */
import { CLASS_NAMES, CLASSES_SOON } from "../shared/lists";
import { h, modal } from "./dom";
import { change, S } from "./state";
import { applyClassRule, medal, soonMedal, STAGES, STYLE_NAMES } from "./views/presets";

const LS = "poe2f.editor.onboarded";

export function maybeOnboard(): void {
  if (localStorage.getItem(LS)) return;
  let stage = 0;
  let cls = "Any";
  let style = "NORMAL";
  const styles = [...new Set((S.catalog?.filters ?? []).map((f) => f.style))].sort((a, b) => (a === "NORMAL" ? -1 : b === "NORMAL" ? 1 : a.localeCompare(b)));
  const pick = (opts: [string, string][], value: () => string, set: (v: string) => void) => {
    const wrap = h("div", { class: "ob-opts" });
    const draw = () => {
      wrap.replaceChildren(...opts.map(([v, label]) => h("button", { class: `ob-opt${value() === v ? " on" : ""}`, text: label, onclick: () => { set(v); draw(); } })));
    };
    draw();
    return wrap;
  };
  const classRow = () => {
    const wrap = h("div", { class: "medals ob-medals", attrs: { role: "radiogroup", "aria-label": "Class" } });
    const draw = () => wrap.replaceChildren(...["Any", ...CLASS_NAMES].map((c) =>
      h("div", { class: "medal-cell" }, medal(c, cls === c, "sm", () => { cls = c; draw(); }), h("span", { class: `medal-name${cls === c ? " on" : ""}`, text: c === "Any" ? "Not sure" : c }))), ...CLASSES_SOON.map((c) => soonMedal(c, "sm")));
    draw();
    return wrap;
  };
  const body = h("div", { class: "ob" },
    h("p", { class: "muted", text: "Three quick questions and you'll have a filter that fits. You can change everything later." }),
    h("h3", { text: "1. Where are you in the game?" }),
    pick(STAGES.map((s, i): [string, string] => [String(i), `${s.name} (${s.level})`]), () => String(stage), (v) => (stage = Number(v))),
    h("h3", { text: "2. Which class are you playing?" }),
    classRow(),
    h("h3", { text: "3. Which look do you like?" }),
    pick(styles.map((s): [string, string] => [s, STYLE_NAMES[s] ?? s.charAt(0) + s.slice(1).toLowerCase()]), () => style, (v) => (style = v)));
  const done = (apply: boolean) => {
    localStorage.setItem(LS, "1");
    m.close();
    if (!apply) return;
    change((r) => {
      r.base = { level: STAGES[stage].strict, style };
      r.prefs = { ...(r.prefs ?? {}), stage, ...(cls !== "Any" ? { cls } : {}) };
      applyClassRule(r, cls);
    });
    location.hash = "#preview";
  };
  const m = modal("Get your filter", body, [h("button", { class: "primary", text: "Show me my filter", onclick: () => done(true) })]);
  m.el.querySelector(".modal-head .x")?.addEventListener("click", () => localStorage.setItem(LS, "1"));
  m.el.querySelector(".modal-actions button:last-child")?.addEventListener("click", () => localStorage.setItem(LS, "1"));
}
