/** Tiny DOM helpers. Styles go through the CSSOM (allowed by our CSP); text through textContent. */
type Kid = Node | string | number | null | undefined | false;
type Props = {
  class?: string;
  text?: string;
  title?: string;
  style?: Partial<CSSStyleDeclaration>;
  data?: Record<string, string>;
  attrs?: Record<string, string>;
  [on: `on${string}`]: ((e: never) => void) | undefined;
} & Record<string, unknown>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = String(v);
    else if (k === "text") el.textContent = String(v);
    else if (k === "style") Object.assign(el.style, v);
    else if (k === "data") for (const [dk, dv] of Object.entries(v as Record<string, string>)) el.dataset[dk] = dv;
    else if (k === "attrs") for (const [ak, av] of Object.entries(v as Record<string, string>)) el.setAttribute(ak, av);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k in el) (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, String(v));
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(typeof kid === "object" ? kid : String(kid));
  }
  return el;
}

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;

export function clear(el: Element, ...kids: (Kid | Kid[])[]): void {
  el.replaceChildren();
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(typeof kid === "object" ? kid : String(kid));
}

let toastTimer = 0;
export function toast(msg: string, bad = false): void {
  let t = document.getElementById("toast");
  if (!t) document.body.append((t = h("div", { id: "toast", attrs: { role: "status" } })));
  t.textContent = msg;
  t.className = bad ? "show bad" : "show";
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t!.className = ""), 3200);
}

export function modal(title: string, body: Node, actions: Node[] = []): { close: () => void; el: HTMLElement } {
  const close = () => wrap.remove();
  const wrap = h(
    "div",
    { class: "modal-wrap", onclick: (e: MouseEvent) => e.target === wrap && close() },
    h("div", { class: "modal", attrs: { role: "dialog", "aria-label": title } },
      h("div", { class: "modal-head" }, h("h2", { text: title }), h("button", { class: "x", text: "×", title: "Close", onclick: close })),
      body,
      h("div", { class: "modal-actions" }, ...actions, h("button", { text: "Close", onclick: close })),
    ),
  );
  document.body.append(wrap);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      close();
      document.removeEventListener("keydown", onKey);
    }
  };
  document.addEventListener("keydown", onKey);
  return { close, el: wrap };
}

export function download(name: string, text: string, type = "text/plain"): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function ago(sec: number | null | undefined): string {
  if (!sec) return "never";
  const d = Date.now() / 1000 - sec;
  if (d < 90) return "just now";
  if (d < 3600) return `${Math.round(d / 60)} minutes ago`;
  if (d < 86400 * 2) return `${Math.round(d / 3600)} hours ago`;
  return new Date(sec * 1000).toLocaleDateString();
}
