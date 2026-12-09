/** The finished filter text, highlighted, with checks, "only my changes" and search. */
import { sectionOf } from "../../filter/layout";
import { blockText, type Node } from "../../filter/parse";
import { validate } from "../../filter/validate";
import { clear, h } from "../dom";
import { S } from "../state";

let onlyMine = false;
let find = "";
let jump = 0;

const KW = /^(\s*)(Show|Hide|Minimal|Continue|[A-Z][A-Za-z]+)(\b.*)$/;
/** Lines that change how a drop looks or sounds. Every other keyword in a rule is a condition. */
const ACTIONS = new Set(["SetTextColor", "SetBorderColor", "SetBackgroundColor", "SetFontSize", "PlayAlertSound", "PlayAlertSoundPositional",
  "CustomAlertSound", "CustomAlertSoundOptional", "DisableDropSound", "EnableDropSound", "DisableDropSoundIfAlertSound",
  "EnableDropSoundIfAlertSound", "MinimapIcon", "PlayEffect"]);
/** The game's named colors for minimap icons and beams (game data, shown as swatches). */
const GAME_COLOURS: Record<string, string> = { Red: "#ff4b4b", Green: "#5ad75a", Blue: "#4b8cff", Brown: "#b07a3c", White: "#f2f2f2",
  Yellow: "#ffe14b", Cyan: "#4be1e1", Grey: "#9a9a9a", Orange: "#ff9a3c", Pink: "#ff8ad0", Purple: "#b46bff" };

/** Folded sections, by title. The file header starts folded. */
const folded = new Set<string>(["header"]);

type Line = { n: number; text: string; mine: boolean; gap?: boolean };
type Sec = { id: string; num: string; title: string; lines: Line[] };

/** A magnifying glass, the same stroke icon style as the editor's tabs. */
function searchIcon(): HTMLElement {
  const wrap = h("span", { class: "out-search-icon", "aria-hidden": "true" });
  wrap.innerHTML = '<svg viewBox="0 0 20 20" width="16" height="16"><circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M13 13l4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  return wrap;
}

function swatch(bg: string, title: string): HTMLElement {
  return h("span", { class: "swatch", title, "aria-hidden": "true", style: { background: bg } });
}

/** The rest of a rule line after its keyword: quoted names, numbers and operators get their own colors. */
function restEls(rest: string): (string | HTMLElement)[] {
  const out: (string | HTMLElement)[] = [];
  const re = /("[^"]*")|(-?\b\d+\b)|(==|!=|<=|>=|<|>|=)/g;
  let at = 0;
  for (let m = re.exec(rest); m; m = re.exec(rest)) {
    if (m.index > at) out.push(rest.slice(at, m.index));
    out.push(h("span", { class: m[1] ? "str" : m[2] ? "num" : "op", text: m[0] }));
    at = m.index + m[0].length;
  }
  if (at < rest.length) out.push(rest.slice(at));
  return out;
}

/** A trailing comment. Rule tags (NeverSink's $type->x and $tier->y, our [kind rank]) get their own color. */
function commentEl(comment: string): HTMLElement {
  if (/^#\s*[=:-]{6,}/.test(comment)) return h("span", { class: "cm rule-line", text: comment });
  const el = h("span", { class: "cm" });
  const re = /\$(\w+)->(\S+)|\[([a-z][\w -]*) ([SA-F])\]/g;
  let at = 0;
  for (let m = re.exec(comment); m; m = re.exec(comment)) {
    if (m.index > at) el.append(comment.slice(at, m.index));
    el.append(h("span", { class: "of-tag", title: m[1] ?? `${m[3]}, rank ${m[4]}`, text: m[0] }));
    at = m.index + m[0].length;
  }
  if (at < comment.length) el.append(comment.slice(at));
  return el;
}

function lineEl(l: Line): HTMLElement {
  const { n, text, mine } = l;
  const row = h("div", { class: `ln${mine ? " mine" : ""}${n === jump ? " jump" : ""}`, data: { n: String(n) } }, h("i", { text: String(n), "aria-hidden": "true" }));
  const c = text.indexOf("#");
  const code = c >= 0 && !text.slice(0, c).includes('"') ? text.slice(0, c) : text;
  const comment = code.length < text.length ? text.slice(code.length) : "";
  const head = !code.trim() && sectionOf(text);
  if (head) {
    row.classList.add(`h${head.level}`);
    const at = text.indexOf(head.title);
    row.append(h("span", { class: "of-mark", text: text.slice(0, at) }), h("span", { class: "of-title", text: text.slice(at) }));
    return row;
  }
  const m = KW.exec(code);
  if (m) {
    const word = m[2];
    const cls = /^(Show|Hide|Minimal)$/.test(word) ? `act ${word}` : word === "Continue" ? "cont" : ACTIONS.has(word) ? "do" : "if";
    row.append(m[1], h("b", { class: cls, text: word }), ...restEls(m[3]));
    const rgb = /^\s*Set\w+Color\s+(\d+)\s+(\d+)\s+(\d+)(?:\s+(\d+))?/.exec(code);
    if (rgb) row.append(" ", swatch(`rgba(${rgb[1]},${rgb[2]},${rgb[3]},${Number(rgb[4] ?? 255) / 255})`, `Color ${rgb[1]} ${rgb[2]} ${rgb[3]}`));
    const named = /^\s*(?:MinimapIcon\s+\d+|PlayEffect)\s+([A-Z][a-z]+)/.exec(code);
    if (named && GAME_COLOURS[named[1]]) row.append(" ", swatch(GAME_COLOURS[named[1]], named[1]));
  } else row.append(code);
  if (comment) row.append(commentEl(comment));
  return row;
}

/** Where each section starts: a level-1 banner (ours, "#:: 01 :: Gold", or NeverSink's "[[0100]] Gold"),
 *  keyed by the 1-based line of the bar above it when there is one. */
function sectionStarts(all: string[]): Map<number, { num: string; title: string }> {
  const out = new Map<number, { num: string; title: string }>();
  const bar = (t: string | undefined) => !!t && /^#\s*([=:-])\1{5,}\s*$/.test(t);
  for (let i = 0; i < all.length; i++) {
    const s = sectionOf(all[i]);
    const credits = /^#::\s+CREDITS\b/.test(all[i]);
    if (!(s && s.level === 1) && !credits) continue;
    // A NeverSink banner only counts between two bars; his contents list repeats the same lines.
    if (!credits && !all[i].startsWith("#::") && !(bar(all[i - 1]) && bar(all[i + 1]))) continue;
    out.set(bar(all[i - 1]) ? i : i + 1, credits ? { num: "", title: "Credits" } : { num: s!.num, title: s!.title });
  }
  return out;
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
  const q = find.trim().toLowerCase();
  const filtering = onlyMine || !!q;
  const all = S.out.text.split("\n");
  const starts = sectionStarts(all);
  const secs: Sec[] = [{ id: "header", num: "", title: "About this filter: version, install notes and contents", lines: [] }];
  let shown = 0;
  S.out.nodes.forEach((n, i) => {
    const start = S.out.lineOf[i];
    const isMine = mine.has(n);
    const lines = n.kind === "raw" ? [n.text] : blockText(n).split("\n");
    const s = starts.get(start);
    if (s) secs.push({ id: `${s.num} ${s.title}`, num: s.num, title: s.title, lines: [] });
    if (onlyMine && !isMine) return;
    if (q && !lines.some((l) => l.toLowerCase().includes(q))) return;
    const sec = secs[secs.length - 1];
    lines.forEach((l, k) => { if (shown++ < 20000) sec.lines.push({ n: start + k, text: l, mine: isMine }); });
    if (filtering && sec.lines.length) sec.lines[sec.lines.length - 1].gap = true;
  });
  // A jump into a folded section opens it.
  if (line) for (const sec of secs) if (sec.lines.some((l) => l.n === line)) folded.delete(sec.id);

  const pre = h("div", { class: "code", role: "region", "aria-label": "Filter text", tabindex: "0" });
  const paint = (body: HTMLElement, sec: Sec) => {
    const frag = document.createDocumentFragment();
    for (const l of sec.lines) {
      frag.append(lineEl(l));
      if (l.gap) frag.append(h("div", { class: "ln gap" }));
    }
    body.append(frag);
  };
  for (const sec of secs) {
    if (!sec.lines.length) continue;
    const open = filtering || !folded.has(sec.id);
    const body = h("div", { class: "of-body" });
    const wrap = h("div", { class: `of-sec${open ? " open" : ""}${sec.id === "header" ? " of-header" : ""}`, data: { sec: sec.id } });
    const mineCount = sec.lines.filter((l) => l.mine).length;
    const toggle = h("button", { type: "button", class: "of-head", "aria-expanded": String(open), title: open ? "Fold this section" : "Unfold this section",
      onclick: () => {
        const nowOpen = !wrap.classList.contains("open");
        wrap.classList.toggle("open", nowOpen);
        toggle.setAttribute("aria-expanded", String(nowOpen));
        toggle.title = nowOpen ? "Fold this section" : "Unfold this section";
        if (nowOpen) { folded.delete(sec.id); if (!body.childElementCount) paint(body, sec); } else folded.add(sec.id);
      } },
      h("span", { class: "of-caret", "aria-hidden": "true" }),
      sec.num ? h("span", { class: "of-num", text: sec.num }) : null,
      h("span", { class: "of-title", text: sec.title }),
      mineCount ? h("span", { class: "of-mine", text: "your changes" }) : null,
      h("span", { class: "of-count", text: `${sec.lines.length.toLocaleString()} lines` }));
    if (open) paint(body, sec); // Folded sections are drawn when first opened, which keeps big files quick.
    wrap.append(toggle, body);
    pre.append(wrap);
  }
  const named = secs.filter((s) => s.num && s.lines.length);
  const setAll = (fold: boolean) => {
    for (const s of secs) fold ? folded.add(s.id) : folded.delete(s.id);
    renderOutput(root);
  };
  const jumpTo = h("select", { class: "out-jump", "aria-label": "Jump to a section", disabled: filtering || !named.length,
    onchange: (e: Event) => {
      const id = (e.target as HTMLSelectElement).value;
      const sec = secs.find((s) => s.id === id);
      if (sec?.lines[0]) renderOutput(root, sec.lines[0].n);
    } },
    h("option", { value: "", text: "Jump to section…" }),
    ...named.map((s) => h("option", { value: s.id, text: `${s.num}  ${s.title}` })));

  const totalLines = S.out.lineOf.length ? S.out.text.split("\n").length : 0;
  const search = h("input", { type: "search", class: "out-search", placeholder: "Search the filter, e.g. Divine Orb", value: find, "aria-label": "Search the filter",
    onchange: (e: Event) => { find = (e.target as HTMLInputElement).value; renderOutput(root); } });
  clear(root, h("div", { class: "output" },
    h("div", { class: "out-bar", role: "toolbar", "aria-label": "Filter output tools" },
      h("label", { class: "out-search-wrap" }, searchIcon(), search),
      h("label", { class: `out-toggle${onlyMine ? " on" : ""}` },
        h("input", { type: "checkbox", checked: onlyMine, onchange: (e: Event) => { onlyMine = (e.target as HTMLInputElement).checked; renderOutput(root); } }),
        h("span", { text: "Only my changes" }), h("span", { class: "out-count", text: String(mine.size) })),
      jumpTo,
      h("span", { class: "out-folds" },
        h("button", { type: "button", class: "out-fold", text: "Fold all", disabled: filtering, onclick: () => setAll(true) }),
        h("button", { type: "button", class: "out-fold", text: "Unfold all", disabled: filtering, onclick: () => setAll(false) })),
      h("span", { class: "grow" }),
      h("span", { class: "out-meta", text: `${totalLines.toLocaleString()} lines · ${(S.out.text.length / 1024).toFixed(0)} KB` }),
      errors.length
        ? h("span", { class: "out-status bad", role: "status", text: `${errors.length} problem${errors.length === 1 ? "" : "s"}: the game may refuse this filter` })
        : h("span", { class: "out-status ok", role: "status", text: "✓ No syntax problems" }),
      (() => {
        // Searching or "Only my changes": copy just the rules on screen. Otherwise the whole file.
        const label = filtering ? "Copy shown rules" : "Copy all";
        const text = filtering ? secs.flatMap((x) => x.lines.map((l) => l.text + (l.gap ? "\n" : ""))).join("\n") : S.out.text;
        const b = h("button", { class: "out-copy", text: label, title: filtering ? "Copy only the rules that match, e.g. to share them" : "Copy the whole .filter file",
          onclick: () => navigator.clipboard?.writeText(text).then(() => { b.textContent = "Copied"; setTimeout(() => (b.textContent = label), 1500); }) });
        return b;
      })()),
    errors.length ? h("ul", { class: "problems" }, ...errors.slice(0, 20).map((p) => h("li", { class: "error" }, h("button", { class: "link", text: `Line ${p.line}`, onclick: () => renderOutput(root, p.line) }), `: ${p.message}`))) : null,
    S.out.report.skipped.length
      ? h("div", { class: "banner", text: `Some changes don't fit the newest version of the filter and were left out: ${S.out.report.skipped.join("; ")}` })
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
