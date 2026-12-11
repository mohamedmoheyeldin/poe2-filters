/**
 * Site dropdowns: every single-choice <select> on the site opens our own dark gold list instead of
 * the browser's white/blue OS menu (Eldin, 2026-12-08: "the dropdown need to look like part of the website").
 *
 * The <select> itself stays where it is: it keeps its layout, its value, its label, React's and the
 * editor's change handlers, and its keyboard focus. Only the open list is ours. It is built from the
 * select's own <option>/<optgroup> elements each time it opens, so it never goes stale.
 *
 * Accessibility follows the WAI-ARIA "select-only combobox" pattern: focus stays on the select (a
 * combobox), which gets aria-expanded, aria-controls and aria-activedescendant while the list
 * (role=listbox, optgroups as role=group) is open.
 *
 * Keys on a closed select: Enter, Space, Arrow Down/Up and Alt+Arrow Down open the list; typing a
 * letter still jumps to a matching option the native way.
 * Keys in the open list: Arrow Up/Down, Home/End, Page Up/Down move; typing jumps to a match;
 * Enter, Space and Alt+Arrow Up choose; Tab chooses and moves on; Escape closes without a change.
 *
 * Opt out with <select data-native-select>. Multi-selects and list boxes (size > 1) are left alone.
 * Styles: cloud/public/forged-select.css (tokens only).
 */

const OPEN_KEYS = new Set(["Enter", " ", "ArrowDown", "ArrowUp"]);
const GAP = 4; // px between the select and its list
const EDGE = 8; // px kept free at the window's edges
const MAX_H = 360;

let uid = 0;
let current: Menu | null = null;

interface Menu {
  select: HTMLSelectElement;
  pop: HTMLDivElement;
  items: { el: HTMLElement; option: HTMLOptionElement }[];
  active: number;
  typed: string;
  typedAt: number;
  cleanup: () => void;
}

/** Selects this module handles. */
function eligible(t: EventTarget | null): t is HTMLSelectElement {
  return t instanceof HTMLSelectElement && !t.multiple && t.size <= 1 && !t.disabled && !t.hasAttribute("data-native-select");
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, attrs: Record<string, string> = {}): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

function selectName(s: HTMLSelectElement): string {
  const by = s.getAttribute("aria-labelledby");
  const fromIds = by ? by.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim() ?? "").join(" ").trim() : "";
  return s.getAttribute("aria-label") || fromIds || [...(s.labels ?? [])].map((l) => l.textContent?.trim()).filter(Boolean).join(" ") || s.title || "Choose an option";
}

function open(select: HTMLSelectElement) {
  if (current?.select === select) return;
  close();
  const id = `p2-dd-${++uid}`;
  const pop = el("div", "p2-dropdown", { role: "listbox", id, "aria-label": selectName(select), tabindex: "0" });
  const items: Menu["items"] = [];

  const addOption = (o: HTMLOptionElement, into: HTMLElement) => {
    if (o.hidden) return;
    const item = el("div", "p2-dropdown-option", { role: "option", id: `${id}-o${items.length}`, "aria-selected": String(o.selected) });
    if (o.disabled) item.setAttribute("aria-disabled", "true");
    const label = el("span", "p2-dropdown-label");
    label.textContent = o.label || o.text;
    item.append(el("span", "p2-dropdown-check", { "aria-hidden": "true" }), label);
    into.append(item);
    items.push({ el: item, option: o });
  };
  for (const child of [...select.children]) {
    if (child instanceof HTMLOptGroupElement) {
      const gid = `${id}-g${pop.children.length}`;
      const group = el("div", "p2-dropdown-group", { role: "group", "aria-labelledby": gid });
      const head = el("div", "p2-dropdown-heading", { id: gid, role: "presentation" });
      head.textContent = child.label;
      group.append(head);
      for (const o of child.querySelectorAll("option")) addOption(o, group);
      if (group.children.length > 1) pop.append(group);
    } else if (child instanceof HTMLOptionElement) addOption(child, pop);
  }
  if (!items.length) return;

  // Mouse/touch: choose on click; never take focus from the select.
  pop.addEventListener("mousedown", (e) => e.preventDefault());
  pop.addEventListener("click", (e) => {
    const i = items.findIndex((it) => it.el.contains(e.target as Node));
    if (i >= 0 && !items[i].option.disabled) choose(i);
  });
  pop.addEventListener("pointermove", (e) => {
    const i = items.findIndex((it) => it.el.contains(e.target as Node));
    if (i >= 0 && i !== current?.active && !items[i].option.disabled) setActive(i, false);
  });

  // The list lives in the select's dialog or page landmark: a click on it then isn't "outside" a
  // dialog, and screen readers find it in the same region as the select.
  (select.closest("[role=dialog],[role=alertdialog],dialog,main,[role=main],header,footer,nav,aside") ?? document.body).append(pop);
  const place = () => position(select, pop);
  const outside = (e: Event) => { if (!pop.contains(e.target as Node) && e.target !== select) close(); };
  const onScroll = (e: Event) => { if (!pop.contains(e.target as Node)) place(); };
  document.addEventListener("pointerdown", outside, true);
  window.addEventListener("scroll", onScroll, true);
  window.addEventListener("resize", place);
  select.addEventListener("blur", close);

  select.setAttribute("aria-expanded", "true");
  select.setAttribute("aria-controls", id);
  select.classList.add("p2-dropdown-open");

  current = {
    select, pop, items, active: -1, typed: "", typedAt: 0,
    cleanup: () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
      select.removeEventListener("blur", close);
    },
  };
  place();
  const sel = items.findIndex((it) => it.option.selected);
  setActive(sel >= 0 ? sel : step(-1, 1), true, "center");
  requestAnimationFrame(() => pop.classList.add("is-open"));
}

function close() {
  const m = current;
  if (!m) return;
  current = null;
  m.cleanup();
  m.pop.remove();
  m.select.setAttribute("aria-expanded", "false");
  m.select.removeAttribute("aria-activedescendant");
  m.select.removeAttribute("aria-controls");
  m.select.classList.remove("p2-dropdown-open");
}

function position(select: HTMLSelectElement, pop: HTMLElement) {
  const r = select.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  if (r.bottom < 0 || r.top > vh) { close(); return; }
  const below = vh - r.bottom - GAP - EDGE;
  const above = r.top - GAP - EDGE;
  pop.style.minWidth = `${Math.round(r.width)}px`;
  pop.style.maxWidth = `${vw - 2 * EDGE}px`;
  pop.style.maxHeight = "";
  const natural = Math.min(pop.scrollHeight, MAX_H);
  const up = below < Math.min(natural, 200) && above > below;
  const h = Math.max(120, Math.min(natural, up ? above : below));
  pop.style.maxHeight = `${h}px`;
  pop.style.top = `${Math.round(up ? r.top - GAP - Math.min(natural, h) : r.bottom + GAP)}px`;
  const w = pop.offsetWidth;
  pop.style.left = `${Math.round(Math.max(EDGE, Math.min(r.left, vw - EDGE - w)))}px`;
  // A transformed ancestor (an animating dialog) moves "fixed" boxes: correct by what we measure.
  const want = { top: Number.parseFloat(pop.style.top), left: Number.parseFloat(pop.style.left) };
  const got = pop.getBoundingClientRect();
  if (Math.abs(got.top - want.top) > 0.5 || Math.abs(got.left - want.left) > 0.5) {
    pop.style.top = `${Math.round(2 * want.top - got.top)}px`;
    pop.style.left = `${Math.round(2 * want.left - got.left)}px`;
  }
  pop.dataset.side = up ? "top" : "bottom";
}

/** Next enabled option from `from`, moving by `dir` (clamped at the ends). */
function step(from: number, dir: number): number {
  const items = current!.items;
  let i = from;
  for (let n = 0; n < items.length; n++) {
    const j = i + dir;
    if (j < 0 || j >= items.length) break;
    i = j;
    if (!items[i].option.disabled) return i;
  }
  return items[from]?.option.disabled === false ? from : Math.max(0, Math.min(items.length - 1, from));
}

function setActive(i: number, scroll = true, block: ScrollLogicalPosition = "nearest") {
  const m = current;
  if (!m || i < 0) return;
  m.items[m.active]?.el.classList.remove("is-active");
  m.active = i;
  const it = m.items[i].el;
  it.classList.add("is-active");
  m.select.setAttribute("aria-activedescendant", it.id);
  if (!scroll) return;
  // Scroll only the list, never the page. The list is fixed-position, so it is every option's offsetParent.
  const pop = m.pop;
  const prev = it.previousElementSibling;
  const head = prev?.classList.contains("p2-dropdown-heading") ? (prev as HTMLElement).offsetHeight : 0; // first in its group: keep the heading in view
  const top = it.offsetTop;
  if (block === "center") pop.scrollTop = top - (pop.clientHeight - it.offsetHeight) / 2;
  else if (top - head < pop.scrollTop) pop.scrollTop = top - head;
  else if (top + it.offsetHeight > pop.scrollTop + pop.clientHeight) pop.scrollTop = top + it.offsetHeight - pop.clientHeight;
}

function choose(i: number) {
  const m = current;
  if (!m) return;
  const o = m.items[i]?.option;
  const select = m.select;
  close();
  if (!o || o.disabled || o.selected) return;
  select.value = o.value;
  if (select.selectedIndex !== o.index) select.selectedIndex = o.index;
  select.dispatchEvent(new Event("input", { bubbles: true }));
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function typeahead(key: string) {
  const m = current!;
  const now = Date.now();
  m.typed = (now - m.typedAt > 700 ? "" : m.typed) + key.toLowerCase();
  m.typedAt = now;
  const n = m.items.length;
  const same = m.typed.split("").every((c) => c === m.typed[0]);
  const q = same ? m.typed[0] : m.typed;
  const startAt = same || m.typed.length === 1 ? m.active + 1 : m.active;
  for (let k = 0; k < n; k++) {
    const i = (startAt + k) % n;
    const it = m.items[i];
    if (!it.option.disabled && (it.option.label || it.option.text).trim().toLowerCase().startsWith(q)) { setActive(i); return; }
  }
}

function onKey(e: KeyboardEvent) {
  const select = e.target;
  if (!eligible(select)) return;
  const m = current?.select === select ? current : null;
  if (!m) {
    if ((OPEN_KEYS.has(e.key) && !e.ctrlKey && !e.metaKey) || (e.altKey && e.key === "ArrowDown")) {
      e.preventDefault();
      open(select);
    }
    return;
  }
  const last = m.items.length - 1;
  switch (e.key) {
    case "ArrowDown": if (e.altKey) break; setActive(step(m.active, 1)); break;
    case "ArrowUp": if (e.altKey) { choose(m.active); break; } setActive(step(m.active, -1)); break;
    case "Home": setActive(step(-1, 1)); break;
    case "End": setActive(step(last + 1, -1)); break;
    case "PageDown": setActive(step(Math.min(last, m.active + 9), 1)); break;
    case "PageUp": setActive(step(Math.max(0, m.active - 9), -1)); break;
    case "Enter": choose(m.active); break;
    case "Escape": close(); break;
    case "Tab": choose(m.active); return; // let focus move on
    case " ":
      if (Date.now() - m.typedAt < 700 && m.typed) typeahead(" ");
      else choose(m.active);
      break;
    default:
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) typeahead(e.key);
      else return;
  }
  e.preventDefault();
  e.stopPropagation();
}

function onPress(e: Event) {
  const select = e.target;
  if (!eligible(select)) return;
  if (e instanceof MouseEvent && e.button !== 0) return;
  e.preventDefault(); // keep the browser's own menu shut
  if (current?.select === select) { close(); return; }
  // Touch: don't focus (on phones that can bring the native picker back); the list closes on an outside tap.
  if (e.type !== "touchend") select.focus({ preventScroll: true });
  open(select);
}

let touchStart: { x: number; y: number } | null = null;

let installed = false;

/** Turn on the site's dropdowns for the whole page (idempotent). */
export function installForgedSelects(doc: Document = document): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  doc.addEventListener("keydown", onKey, true);
  doc.addEventListener("mousedown", onPress, true);
  // Phones: the native picker opens on touch, before any mouse event; stop it there.
  doc.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    touchStart = eligible(e.target) && t ? { x: t.clientX, y: t.clientY } : null;
  }, { capture: true, passive: true });
  doc.addEventListener("touchend", (e) => {
    if (!eligible(e.target) || !e.cancelable || !touchStart) return;
    const t = e.changedTouches[0];
    const moved = t && Math.hypot(t.clientX - touchStart.x, t.clientY - touchStart.y) > 10;
    touchStart = null;
    if (moved) return; // that was a scroll, not a tap
    onPress(e);
  }, { capture: true, passive: false });
  // A select that React or the editor removes while open takes its list with it.
  new MutationObserver(() => { if (current && !current.select.isConnected) close(); })
    .observe(doc.body, { childList: true, subtree: true });
}
