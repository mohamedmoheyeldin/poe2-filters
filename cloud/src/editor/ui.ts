/** Shared page pieces: centered section titles and dismissible explainer boxes. */
import { h } from "./dom";

export function sectionTitle(title: string, subtitle?: string, ...extra: (Node | null)[]): HTMLElement {
  return h("div", { class: "sec-title" }, h("h2", { text: title }), subtitle ? h("p", { text: subtitle }) : null, ...extra);
}

const LS = "poe2f.editor.dismissed";
const dismissed = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(LS) || "[]");
  } catch {
    return [];
  }
};

/** Gold-bordered help box; "(I understand, dismiss)" hides it for good. */
export function explainer(id: string, title: string, ...body: (string | Node)[]): HTMLElement | null {
  if (dismissed().includes(id)) return null;
  const box: HTMLElement = h("div", { class: "explainer" },
    h("button", { class: "x", text: "×", title: "Dismiss", onclick: () => dismiss() }),
    h("div", { class: "ex-title" }, h("b", { text: "Explainer: " }), h("span", { text: title })),
    ...body.map((b) => (typeof b === "string" ? h("p", { text: b }) : b)),
    h("button", { class: "link", text: "(I understand, dismiss)", onclick: () => dismiss() }));
  const dismiss = () => {
    localStorage.setItem(LS, JSON.stringify([...dismissed(), id]));
    box.remove();
  };
  return box;
}

export function resetExplainers(): void {
  localStorage.removeItem(LS);
}

/** Segmented buttons. `hints` (optional) are tooltips for the last options, lined up from the end. */
export function seg<T extends string>(options: [T, string][], value: T, on: (v: T) => void, hints: string[] = []): HTMLElement {
  const skip = options.length - hints.length;
  return h("div", { class: "seg" }, ...options.map(([v, label], i) => h("button", { class: v === value ? "on" : "", text: label, title: i >= skip ? hints[i - skip] : undefined, onclick: () => on(v) })));
}

/** Square checkbox with a small-caps label, like the reference site. */
export function check(label: string, checked: boolean, on: (v: boolean) => void, title?: string): HTMLElement {
  return h("label", { class: "chk", title },
    h("input", { type: "checkbox", checked, onchange: (e: Event) => on((e.target as HTMLInputElement).checked) }),
    h("span", { text: label }));
}
