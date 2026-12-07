/**
 * Find anything in the whole filter (Ctrl+K or /): items by name, with the rule and tier that
 * decide them, rules by what they check, and your own custom rules. Every item links to its tier
 * list, its place in the Filter Output, and the PoE2 wiki and a guide.
 */
import { tierName, typeTitles } from "../filter/summary";
import { RANK_INFO, rankOfTier } from "./ranks";
import { clear, h } from "./dom";
import { icon } from "./icons";
import { S } from "./state";
import { showLine } from "./views/output";

/** Wiki and database pages for an item (opened in a new tab). */
export const wikiUrl = (item: string) => ` /g, "_"))}`;
export const guideUrl = (item: string) => ` /g, "_"))}`;

export function itemLinks(item: string): HTMLElement {
  const a = (href: string, text: string, title: string) => h("a", { href, target: "_blank", rel: "noopener", text, title });
  return h("span", { class: "item-links" }, a(wikiUrl(item), "Wiki", `${item} on the PoE2 wiki`), a(guideUrl(item), "a guide", `${item} on a guide`));
}

interface Hit { kind: "item" | "rule" | "custom"; title: string; sub: string; line?: number; type?: string; item?: string; hidden?: boolean }

function search(q: string): Hit[] {
  const needle = q.trim().toLowerCase();
  if (needle.length < 2) return [];
  const titles = typeTitles(S.out.nodes);
  const out: Hit[] = [];
  // Items: the tier that decides each one is its first tier in file order.
  const seen = new Set<string>();
  for (const [type, tiers] of S.out.lists) {
    for (const t of tiers) for (const item of t.items) {
      if (seen.has(item) || !item.toLowerCase().includes(needle)) continue;
      seen.add(item);
      const b = t.blocks[0];
      const i = b ? S.out.nodes.indexOf(b) : -1;
      const mine = type === "custom" ? S.doc.recipe.rules?.find((r) => r.id === t.tier) : undefined;
      const where = type === "custom" ? `Your rule “${mine?.name ?? "custom rule"}”` : `${titles.get(type) ?? type} · ${RANK_INFO[rankOfTier(t)].name}`;
      out.push({ kind: "item", title: item, sub: where, type: type === "custom" ? undefined : type, item, hidden: b?.action === "Hide", line: i >= 0 ? S.out.lineOf[i] : undefined });
    }
  }
  out.sort((a, b) => Number(!a.title.toLowerCase().startsWith(needle)) - Number(!b.title.toLowerCase().startsWith(needle)) || a.title.localeCompare(b.title));
  // Your custom rules, by name or condition.
  for (const r of S.doc.recipe.rules ?? []) {
    if (`${r.name} ${r.conds.join(" ")}`.toLowerCase().includes(needle)) out.push({ kind: "custom", title: r.name || "Custom rule", sub: r.conds.join(" · ") || "Every item" });
  }
  // Rules whose conditions or tags mention it (e.g. "WaystoneTier", "rings", "exotic").
  let rules = 0;
  S.out.nodes.forEach((n, i) => {
    if (rules >= 40 || n.kind !== "block") return;
    const text = `${n.rest} ${n.lines.join(" ")}`;
    if (!text.toLowerCase().includes(needle)) return;
    rules++;
    const cond = n.lines.find((l) => l.toLowerCase().includes(needle)) ?? n.lines[0] ?? "";
    const mine = n.type === "custom" ? S.doc.recipe.rules?.find((r) => r.id === n.tier) : undefined;
    const what = n.type === "custom" ? `your rule “${mine?.name ?? "custom rule"}”` : `${titles.get(n.type ?? "") ?? n.type ?? "a rule"}${n.tier && /^([a-z]|t\d+)$/.test(n.tier) ? `, ${tierName(n.tier)}` : ""}`;
    out.push({ kind: "rule", title: `${n.action} · ${what}`, sub: cond.trim(), line: S.out.lineOf[i], hidden: n.action === "Hide" });
  });
  return out.slice(0, 120);
}

let last = "";

export function openFind(): void {
  if (document.querySelector(".find-wrap")) return;
  const input = h("input", { type: "search", class: "find-input", placeholder: "Find an item or rule, e.g. Divine Orb, Rings, WaystoneTier", value: last, "aria-label": "Find in the filter", autocomplete: "off" });
  const list = h("div", { class: "find-results", role: "listbox", "aria-label": "Results" });
  const close = () => { wrap.remove(); document.removeEventListener("keydown", onKey); };
  const go = (fn: () => void) => () => { close(); fn(); };
  const draw = () => {
    last = (input as HTMLInputElement).value;
    const hits = search(last);
    const counts = { item: hits.filter((x) => x.kind === "item").length, rule: hits.filter((x) => x.kind === "rule").length, custom: hits.filter((x) => x.kind === "custom").length };
    clear(list,
      last.trim().length < 2 ? h("p", { class: "muted find-empty", text: "Type two letters or more. Items show the rule that decides them, with links to the tier list, the filter text and the wiki." })
        : !hits.length ? h("p", { class: "muted find-empty", text: `Nothing in this filter matches “${last.trim()}”.` })
          : h("p", { class: "muted find-count", text: [counts.item && `${counts.item} item${counts.item === 1 ? "" : "s"}`, counts.custom && `${counts.custom} of your rules`, counts.rule && `${counts.rule} rule${counts.rule === 1 ? "" : "s"}`].filter(Boolean).join(" · ") }),
      ...hits.map((x) => h("div", { class: `find-hit ${x.kind}${x.hidden ? " hidden" : ""}`, role: "option" },
        h("div", { class: "find-main" },
          h("b", { text: x.title }),
          h("span", { class: "find-sub", text: x.sub }),
          x.hidden ? h("span", { class: "find-tag", text: "Hidden" }) : null),
        h("div", { class: "find-acts" },
          x.kind === "item" && x.type ? h("button", { text: "Tier list", title: "Move it to another tier", onclick: go(() => { location.hash = `#tiers/${encodeURIComponent(x.type!)}`; }) }) : null,
          x.kind === "custom" ? h("button", { text: "Edit", onclick: go(() => { location.hash = "#custom"; }) }) : null,
          x.line ? h("button", { text: "In filter", title: "Show it in the Filter Output", onclick: go(() => showLine(x.line!)) }) : null,
          x.item ? itemLinks(x.item) : null))));
  };
  input.addEventListener("input", draw);
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  const wrap = h("div", { class: "modal-wrap find-wrap", onclick: (e: MouseEvent) => e.target === wrap && close() },
    h("div", { class: "modal find", attrs: { role: "dialog", "aria-label": "Find in the filter" } },
      h("div", { class: "find-bar" }, icon("search", 18), input, h("button", { class: "x", text: "×", title: "Close", "aria-label": "Close", onclick: close })),
      list));
  document.body.append(wrap);
  draw();
  (input as HTMLInputElement).focus();
  (input as HTMLInputElement).select();
}
