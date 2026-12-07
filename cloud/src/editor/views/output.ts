/** The finished filter text, highlighted, with checks, "only my changes" and search. */
import { blockText, type Node } from "../../filter/parse";
import { validate } from "../../filter/validate";
import { clear, h } from "../dom";
import { S } from "../state";

let onlyMine = false;
let find = "";
let jump = 0;

const KW = /^(\s*)(Show|Hide|Minimal|Continue|[A-Z][A-Za-z]+)(\b.*)$/;

/** A magnifying glass, the same stroke icon style as the editor's tabs. */
function searchIcon(): HTMLElement {
  const wrap = h("span", { class: "out-search-icon", "aria-hidden": "true" });
  wrap.innerHTML = '<svg viewBox="0 0 20 20" width="16" height="16"><circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M13 13l4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  return wrap;
}

/** The rest of a rule line after its keyword: quoted names, numbers and operators get their own colours. */
function restEls(rest: string): (string | HTMLElement)[] {
  const out: (string | HTMLElement)[] = [];
  const re = /("[^"]*")|(\b\d+\b)|(==|!=|<=|>=|<|>|=)/g;
  let at = 0;
  for (let m = re.exec(rest); m; m = re.exec(rest)) {
    if (m.index > at) out.push(rest.slice(at, m.index));
    out.push(h("span", { class: m[1] ? "str" : m[2] ? "num" : "op", text: m[0] }));
    at = m.index + m[0].length;
  }
  if (at < rest.length) out.push(rest.slice(at));
  return out;
}

function lineEl(n: number, text: string, mine: boolean): HTMLElement {
  const row = h("div", { class: `ln${mine ? " mine" : ""}${n === jump ? " jump" : ""}`, data: { n: String(n) } }, h("i", { text: String(n), "aria-hidden": "true" }));
  const c = text.indexOf("#");
  const code = c >= 0 && !text.slice(0, c).includes('"') ? text.slice(0, c) : text;
  const comment = code.length < text.length ? text.slice(code.length) : "";
  const m = KW.exec(code);
  if (m) {
    row.append(m[1], h("b", { class: /^(Show|Hide|Minimal)$/.test(m[2]) ? `act ${m[2]}` : "kw", text: m[2] }));
    const color = /^\s*Set\w+Color\s+(\d+)\s+(\d+)\s+(\d+)(?:\s+(\d+))?/.exec(code);
    if (color) row.append(" ", h("span", { class: "swatch", style: { background: `rgba(${color[1]},${color[2]},${color[3]},${Number(color[4] ?? 255) / 255})` } }));
    row.append(...restEls(m[3]));
  } else row.append(code);
  // Section rulers (#==== and #----) are quieter than the words between them.
  if (comment) row.append(h("span", { class: /^#\s*[=-]{6,}/.test(comment) ? "cm rule-line" : "cm", text: comment }));
  return row;
}

/** Blocks that differ from NeverSink's, by header. */
function changedNodes(): Set<Node> {
  const base = new Map<string, string>();
  for (const n of S.baseNodes) if (n.kind === "block") base.set(`${n.action}${n.rest}`.replace(/^(Show|Hide)/, ""), blockText(n));
  const out = new Set<Node>();
  for (const n of S.out.nodes) {
    if (n.kind !== "block") continue;
    const key = `${n.action}${n.rest}`.replace(/^(Show|Hide)/, "");
    if (base.get(key) !== blockText(n)) out.add(n);
  }
  return out;
}

export function renderOutput(root: HTMLElement, line = 0): void {
  jump = line;
  const errors = validate(S.out.text).filter((p) => p.level === "error");
  const mine = changedNodes();
  const pre = h("div", { class: "code", role: "region", "aria-label": "Filter text", tabindex: "0" });
  const q = find.trim().toLowerCase();
  let shown = 0;
  S.out.nodes.forEach((n, i) => {
    const start = S.out.lineOf[i];
    const isMine = mine.has(n);
    if (onlyMine && !isMine) return;
    const lines = n.kind === "raw" ? [n.text] : blockText(n).split("\n");
    if (q && !lines.some((l) => l.toLowerCase().includes(q))) return;
    lines.forEach((l, k) => {
      if (shown++ < 20000) pre.append(lineEl(start + k, l, isMine));
    });
    if (onlyMine || q) pre.append(h("div", { class: "ln gap" }));
  });

  const totalLines = S.out.lineOf.length ? S.out.text.split("\n").length : 0;
  const search = h("input", { type: "search", class: "out-search", placeholder: "Search the filter, e.g. Divine Orb", value: find, "aria-label": "Search the filter",
    onchange: (e: Event) => { find = (e.target as HTMLInputElement).value; renderOutput(root); } });
  clear(root, h("div", { class: "output" },
    h("div", { class: "out-bar", role: "toolbar", "aria-label": "Filter output tools" },
      h("label", { class: "out-search-wrap" }, searchIcon(), search),
      h("label", { class: `out-toggle${onlyMine ? " on" : ""}` },
        h("input", { type: "checkbox", checked: onlyMine, onchange: (e: Event) => { onlyMine = (e.target as HTMLInputElement).checked; renderOutput(root); } }),
        h("span", { text: "Only my changes" }), h("span", { class: "out-count", text: String(mine.size) })),
      h("span", { class: "grow" }),
      h("span", { class: "out-meta", text: `${totalLines.toLocaleString()} lines · ${(S.out.text.length / 1024).toFixed(0)} KB` }),
      errors.length
        ? h("span", { class: "out-status bad", role: "status", text: `${errors.length} problem${errors.length === 1 ? "" : "s"}: the game may refuse this filter` })
        : h("span", { class: "out-status ok", role: "status", text: "✓ No syntax problems" }),
      h("button", { class: "out-copy", text: "Copy", title: "Copy the whole filter", onclick: () => navigator.clipboard?.writeText(S.out.text).then(() => { const b = root.querySelector<HTMLButtonElement>(".out-copy"); if (b) { b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy"), 1500); } }) })),
    errors.length ? h("ul", { class: "problems" }, ...errors.slice(0, 20).map((p) => h("li", { class: "error" }, h("button", { class: "link", text: `Line ${p.line}`, onclick: () => renderOutput(root, p.line) }), `: ${p.message}`))) : null,
    S.out.report.skipped.length
      ? h("div", { class: "banner", text: `Some changes don't fit the newest NeverSink filter and were left out: ${S.out.report.skipped.join("; ")}` })
      : null,
    pre));
  if (line) requestAnimationFrame(() => pre.querySelector(`[data-n="${line}"]`)?.scrollIntoView({ block: "center" }));
}

/** Open the Filter Output at a line (the dock listens for this). */
export function showLine(line: number): void {
  window.dispatchEvent(new CustomEvent("poe2f:output", { detail: line }));
}

/** Open the Filter Output at the first rule of a list's tier. */
export function showRuleOf(type: string, tier: string): void {
  const i = S.out.nodes.findIndex((n) => n.kind === "block" && n.type === type && n.tier === tier);
  if (i >= 0) showLine(S.out.lineOf[i]);
}
