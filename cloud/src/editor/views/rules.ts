/** Custom rules (a builder with live checks) and free-text rules for the top and bottom. */
import { listOf } from "../../filter/parse";
import type { CustomRule } from "../../filter/recipe";
import { checkLine, validate } from "../../filter/validate";
import { COND_GROUPS, condKind, joinCond, OPS, quickRules, RARITIES, rulePresets, splitCond } from "./quickrules";
import { clear, h } from "../dom";
import { labelEl } from "../label";
import { change, newId, S } from "../state";
import { styleControls } from "./looks";
import { sectionTitle } from "../ui";
import { byText } from "../../filter/order";

const HINTS: Record<string, string> = {
  BaseType: '== "Divine Orb" "Mirror of Kalandra"',
  Class: '== "Rings" "Amulets"',
  Rarity: ">= Rare",
  AreaLevel: ">= 65",
  ItemLevel: ">= 82",
  StackSize: ">= 10",
  Quality: ">= 15",
  Sockets: ">= 2",
  Corrupted: "False",
  Identified: "True",
  WaystoneTier: ">= 15",
  HasExplicitMod: '"of Haast" "Tyrannical"',
};

/** Item names and classes the filter knows, for autocomplete. */
function lists(): { bases: string[]; classes: string[] } {
  const bases = new Set<string>();
  const classes = new Set<string>();
  for (const n of S.baseNodes) {
    if (n.kind !== "block") continue;
    for (const l of n.lines) {
      if (l.startsWith("BaseType")) listOf(l).values.forEach((v) => bases.add(v));
      else if (l.startsWith("Class")) listOf(l).values.forEach((v) => classes.add(v));
    }
  }
  return { bases: [...bases].sort(byText), classes: [...classes].sort(byText) };
}

function editRule(id: string, fn: (r: CustomRule) => void) {
  change((rec) => {
    const r = rec.rules?.find((x) => x.id === id);
    if (r) fn(r);
  });
}

function condRow(rule: CustomRule, i: number): HTMLElement {
  const line = rule.conds[i];
  const [kw, op, value] = splitCond(line);
  const kind = condKind(kw);
  const problem = checkLine(line);
  const set = (k: string, o: string, v: string) => editRule(rule.id, (x) => { x.conds[i] = joinCond(k, o, v); });
  const known = COND_GROUPS.some((g) => g.items.some(([k]) => k === kw));
  const pick = h("select", { "aria-label": "Condition", onchange: (e: Event) => {
      const k = (e.target as HTMLSelectElement).value;
      const [, o, v] = splitCond(`${k} ${HINTS[k] ?? ""}`);
      set(k, condKind(k) === "bool" ? "" : o, condKind(k) === "bool" ? "True" : v);
    } },
    ...COND_GROUPS.map((g) => h("optgroup", { label: g.name }, ...g.items.map(([k, label]) => h("option", { value: k, text: label, selected: k === kw })))),
    known ? null : h("option", { value: kw, text: kw, selected: true }));
  const ops = OPS[kind];
  const opSel = kind === "bool" ? null : h("select", { class: "op", "aria-label": "Comparison", onchange: (e: Event) => set(kw, (e.target as HTMLSelectElement).value, value) },
    ...ops.map(([o, label]) => h("option", { value: o, text: label, selected: o === op })),
    ops.some(([o]) => o === op) ? null : h("option", { value: op, text: op, selected: true }));
  const val = kind === "bool"
    ? h("select", { "aria-label": "Value", onchange: (e: Event) => set(kw, "", (e.target as HTMLSelectElement).value) },
        h("option", { value: "True", text: "Yes", selected: value !== "False" }), h("option", { value: "False", text: "No", selected: value === "False" }))
    : kind === "rarity" && (op === ">=" || op === "<=")
      ? h("select", { "aria-label": "Rarity", onchange: (e: Event) => set(kw, op, (e.target as HTMLSelectElement).value) },
          ...RARITIES.map((r) => h("option", { value: r, text: r, selected: r === value })))
      : h("input", {
          value, placeholder: (HINTS[kw] ?? "").replace(/^(==|>=|<=|!=|<|>)\s*/, ""), spellcheck: false, "aria-label": "Value",
          type: kind === "num" ? "number" : "text",
          attrs: { list: kw === "BaseType" ? "dl-bases" : kw === "Class" ? "dl-classes" : kind === "rarity" ? "dl-rarity" : "" },
          onchange: (e: Event) => set(kw, op, (e.target as HTMLInputElement).value),
        });
  return h("div", { class: `cond${kind === "bool" ? " bool" : ""}` },
    pick, opSel, val,
    h("button", { class: "x", text: "×", title: "Remove condition", "aria-label": "Remove condition", onclick: () => editRule(rule.id, (x) => { x.conds.splice(i, 1); }) }),
    problem ? h("div", { class: `problem ${problem.level}`, text: problem.message }) : null);
}

function ruleCard(rule: CustomRule, idx: number, total: number): HTMLElement {
  const sample = (() => {
    const b = rule.conds.find((c) => c.startsWith("BaseType"));
    return (b && listOf(b).values[0]) || "Your item";
  })();
  return h("section", { class: `rule-card${rule.on ? "" : " off"}`, data: { rule: rule.id } },
    h("div", { class: "rule-top" },
      h("label", { class: "tiny" }, h("input", { type: "checkbox", checked: rule.on, onchange: (e: Event) => editRule(rule.id, (x) => { x.on = (e.target as HTMLInputElement).checked; }) }), "On"),
      h("input", { class: "rule-name", value: rule.name, maxLength: 60, placeholder: "Rule name", onchange: (e: Event) => editRule(rule.id, (x) => { x.name = (e.target as HTMLInputElement).value; }) }),
      h("input", { class: "rule-folder", value: rule.folder ?? "", maxLength: 40, placeholder: "Folder", title: "Put this rule in a folder, e.g. Build, Hide list, Crafting", "aria-label": "Folder", attrs: { list: "dl-folders" },
        onchange: (e: Event) => editRule(rule.id, (x) => { const v = (e.target as HTMLInputElement).value.trim(); if (v) x.folder = v; else delete x.folder; }) }),
      h("select", { onchange: (e: Event) => editRule(rule.id, (x) => { x.action = (e.target as HTMLSelectElement).value as "Show" | "Hide"; }) },
        h("option", { value: "Show", text: "Show", selected: rule.action === "Show" }), h("option", { value: "Hide", text: "Hide", selected: rule.action === "Hide" })),
      h("button", { text: "↑", title: "Move up (earlier rules win)", disabled: idx === 0, onclick: () => change((r) => { const a = r.rules!; [a[idx - 1], a[idx]] = [a[idx], a[idx - 1]]; }) }),
      h("button", { text: "↓", title: "Move down", disabled: idx === total - 1, onclick: () => change((r) => { const a = r.rules!; [a[idx + 1], a[idx]] = [a[idx], a[idx + 1]]; }) }),
      h("button", { class: "danger", text: "Delete", onclick: () => change((r) => { r.rules = r.rules!.filter((x) => x.id !== rule.id); }) })),
    h("div", { class: "rule-body" },
      h("div", { class: "conds" },
        h("div", { class: "sub", text: "When the item matches all of these:" }),
        ...rule.conds.map((_, i) => condRow(rule, i)),
        rule.conds.length ? null : h("p", { class: "problem warning", text: "No conditions: this rule matches every item." }),
        h("button", { text: "+ Condition", onclick: () => editRule(rule.id, (x) => { x.conds.push('BaseType == ""'); }) })),
      rule.action === "Show"
        ? h("div", { class: "rule-look" },
            h("div", { class: "sub", text: "Then show it like this:" }),
            h("div", { class: "ground mini" }, labelEl(sample, rule.style, { beam: true })),
            styleControls(rule.style, (p) => editRule(rule.id, (x) => { x.style = { ...x.style, ...p }; }), { compact: true }),
            h("label", { class: "tiny", title: "Let the filter's rules below still add their beam, icon or sound" },
              h("input", { type: "checkbox", checked: rule.cont, onchange: (e: Event) => editRule(rule.id, (x) => { x.cont = (e.target as HTMLInputElement).checked; }) }),
              "Keep checking later rules (Continue)"))
        : h("p", { class: "muted", text: "Matching items are hidden (Alt still shows them in game)." })),
  );
}

function freeText(which: "top" | "bottom", title: string, note: string): HTMLElement {
  const text = S.doc.recipe[which] ?? "";
  const problems = validate(text);
  return h("section", { class: "free" },
    h("h3", { text: title }), h("p", { class: "muted small", text: note }),
    h("textarea", {
      value: text, rows: 8, spellcheck: false, placeholder: 'Show\n\tBaseType == "Divine Orb"\n\tSetFontSize 45',
      onchange: (e: Event) => change((r) => { r[which] = (e.target as HTMLTextAreaElement).value; }),
    }),
    problems.length
      ? h("ul", { class: "problems" }, ...problems.map((p) => h("li", { class: p.level, text: `Line ${p.line}: ${p.message}` })))
      : text.trim() ? h("p", { class: "ok small", text: "Looks good." }) : null);
}

/** Which folder the list shows: null = every rule, "" = rules without a folder. */
let folderFilter: string | null = null;
const folders = (rules: CustomRule[]) => [...new Set(rules.map((r) => r.folder).filter((f): f is string => !!f))];

/** Folder chips: show one folder's rules, and turn a whole folder on or off. Filter order stays as it is. */
function folderBar(rules: CustomRule[], rerender: () => void): HTMLElement | null {
  const list = folders(rules);
  if (!list.length) return null;
  if (folderFilter !== null && folderFilter !== "" && !list.includes(folderFilter)) folderFilter = null;
  const chip = (label: string, value: string | null, n: number) =>
    h("button", { class: `folder-chip${folderFilter === value ? " on" : ""}`, "aria-pressed": String(folderFilter === value), onclick: () => { folderFilter = value; rerender(); } },
      h("span", { text: label }), h("small", { text: String(n) }));
  const loose = rules.filter((r) => !r.folder).length;
  const inView = folderFilter === null ? null : rules.filter((r) => (r.folder ?? "") === folderFilter);
  const allOn = inView?.every((r) => r.on);
  return h("div", { class: "folder-bar", role: "toolbar", "aria-label": "Rule folders" },
    chip("All rules", null, rules.length),
    ...list.map((f) => chip(f, f, rules.filter((r) => r.folder === f).length)),
    loose ? chip("No folder", "", loose) : null,
    inView?.length ? h("button", { class: "folder-toggle", text: allOn ? "Turn this folder off" : "Turn this folder on",
      onclick: () => change((r) => { for (const x of r.rules ?? []) if ((x.folder ?? "") === folderFilter) x.on = !allOn; }) }) : null);
}

export function renderRules(root: HTMLElement): void {
  const rules = S.doc.recipe.rules ?? [];
  const { bases, classes } = lists();
  clear(root, h("div", { class: "rules" },
    h("datalist", { id: "dl-bases" }, ...bases.map((b) => h("option", { value: `"${b}"` }))),
    h("datalist", { id: "dl-classes" }, ...classes.map((b) => h("option", { value: `"${b}"` }))),
    h("datalist", { id: "dl-rarity" }, ...RARITIES.map((r) => h("option", { value: r }))),
    sectionTitle("Custom rules", "Your own rules go first in the filter, so they win over the filter's. Every line is checked as you type, and they stay when the filter updates."),
    rules.length ? null : h("div", { class: "panel empty-state" },
      h("h3", { text: "No custom rules yet" }),
      h("p", { class: "muted", text: "A rule picks items with conditions and gives them a look, or hides them. For example:" }),
      h("ul", { class: "examples" },
        h("li", {}, h("b", { text: "Show every Divine Orb huge and red: " }), h("code", { text: 'BaseType == "Divine Orb"' })),
        h("li", {}, h("b", { text: "Hide normal rings in maps: " }), h("code", { text: "AreaLevel >= 65 · Class == \"Rings\" · Rarity == Normal" })),
        h("li", {}, h("b", { text: "Highlight high-tier waystones: " }), h("code", { text: "WaystoneTier >= 15" })))),
    h("h3", { class: "quick-title", text: "Start from a quick rule" }),
    h("p", { class: "muted", text: "Common changes, ready-made. Click one to add it below, then change anything you like." }),
    quickRules((id) => requestAnimationFrame(() => document.querySelector(`[data-rule="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }))),
    h("div", { class: "row" },
      h("button", { class: "primary", text: "+ Add a rule", onclick: () => change((r) => { (r.rules ??= []).push({ id: newId().slice(0, 10), on: true, name: "My rule", action: "Show", conds: ['BaseType == ""'], style: { size: 45, text: [255, 255, 255, 255], border: [255, 255, 255, 255], bg: [180, 40, 40, 255], effect: { color: "Red", temp: false }, icon: { size: 0, color: "Red", shape: "Star" } }, cont: false }); }) }),
      h("button", { text: "+ Hide something", onclick: () => change((r) => { (r.rules ??= []).push({ id: newId().slice(0, 10), on: true, name: "Hide", action: "Hide", conds: ['BaseType == ""'], style: {}, cont: false }); }) })),
    folderBar(rules, () => renderRules(root)),
    h("datalist", { id: "dl-folders" }, ...folders(rules).map((f) => h("option", { value: f }))),
    ...rules.map((r, i) => (folderFilter === null || (r.folder ?? "") === folderFilter ? ruleCard(r, i, rules.length) : null)),
    rulePresets(() => renderRules(root)),
    sectionTitle("Free-text rules", "For filter experts: write rules by hand. They're checked line by line; a broken filter won't load in game."),
    h("div", { class: "stack free-text" },
      freeText("top", "At the very top", "Before everything, including your custom rules."),
      freeText("bottom", "At the very bottom", "After all of the filter's rules: only items nothing else matched reach these.")),
  ));
}
