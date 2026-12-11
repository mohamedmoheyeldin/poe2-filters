/**
 * Search panel pieces for /filters: compact grouped rows (a label cell next to its control),
 * collapsible sections, a searchable dropdown and min/max fields. The dropdown's open list uses the
 * same panel, headings, check mark and rows as every <select> on the site (cloud/public/forged-select.css). Laid out like a trade search
 * panel, drawn in the site's Forged tokens (search-panel CSS in poe2-theme.css).
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { cx } from "@/utils/cx";

/** A section with a checkbox-like header that folds its rows away. Remembers whether it's open. */
export function SearchSection({ id, title, count = 0, defaultOpen = false, children }: { id: string; title: string; count?: number; defaultOpen?: boolean; children: ReactNode }) {
  const key = `poe2f.search.open.${id}`;
  const [open, setOpen] = useState(() => {
    try { const v = localStorage.getItem(key); return v === null ? defaultOpen : v === "1"; } catch { return defaultOpen; }
  });
  const body = useId();
  const toggle = () => { const n = !open; setOpen(n); try { localStorage.setItem(key, n ? "1" : "0"); } catch { /* private mode */ } };
  return (
    <section className="sp-section">
      <button type="button" className="sp-head" aria-expanded={open} aria-controls={body} onClick={toggle}>
        <span className={cx("sp-box", open && "sp-box-on")} aria-hidden />
        <span className="sp-title">{title}</span>
        {count > 0 && <span className="sp-count">{count} set</span>}
      </button>
      <div id={body} hidden={!open} className="sp-rows">{children}</div>
    </section>
  );
}

/** One row: a label cell and its control. `wide` spans both columns of the grid. */
export function SearchRow({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cx("sp-row", wide && "sp-row-wide")}>
      <span className="sp-label">{label}</span>
      <div className="sp-control">{children}</div>
    </div>
  );
}

export interface PickOption { value: string; label: string; group?: string; hint?: string; swatch?: string[]; /** Shown but not choosable (e.g. a class that is coming soon). */ disabled?: boolean }

/** A dropdown with a search box: type to narrow, arrows and Enter to pick, Escape to close. */
export function Picker({ label, value, options, onChange, placeholder = "Any", disabled }: { label: string; value: string; options: PickOption[]; onChange: (v: string) => void; placeholder?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useId();
  // Options of one group sit together under one heading, groups in the order they first appear.
  const all: PickOption[] = useMemo(() => {
    const order = new Map<string, number>();
    for (const o of options) if (!order.has(o.group ?? "")) order.set(o.group ?? "", order.size);
    const sorted = options.map((o, i) => ({ o, i })).sort((a, b) => order.get(a.o.group ?? "")! - order.get(b.o.group ?? "")! || a.i - b.i).map((x) => x.o);
    return [{ value: "", label: placeholder }, ...sorted];
  }, [options, placeholder]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? all.filter((o) => o.value === "" || `${o.label} ${o.group ?? ""} ${o.hint ?? ""}`.toLowerCase().includes(s)) : all;
  }, [all, q]);
  const current = all.find((o) => o.value === value) ?? all[0];
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  useEffect(() => { if (open) { setQ(""); setActive(Math.max(0, all.findIndex((o) => o.value === value))); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (o: PickOption | undefined) => { if (!o || o.disabled) return; onChange(o.value); setOpen(false); };
  return (
    <div ref={root} className="sp-picker">
      <button type="button" className="sp-select" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${current.label}`} onClick={() => setOpen(!open)}>
        {current.swatch && <Swatch colors={current.swatch} />}
        <span className={cx("truncate", !value && "sp-any")}>{current.label}</span>
        <span className="sp-caret" aria-hidden />
      </button>
      {open && (
        <div className="sp-pop p2-dropdown-panel" role="dialog" aria-label={label}>
          <input autoFocus className="sp-find" placeholder={`Search ${label.toLowerCase()}…`} value={q} aria-controls={list}
            aria-activedescendant={shown[active] ? `${list}-${active}` : undefined}
            onChange={(e) => { setQ(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(shown.length - 1, a + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); choose(shown[active]); }
              else if (e.key === "Escape") setOpen(false);
            }} />
          <ul id={list} role="listbox" aria-label={label} className="sp-list">
            {shown.map((o, i) => (
              <li key={o.value || "any"} role="presentation">
                {o.group && o.group !== shown[i - 1]?.group && <span className={cx("p2-dropdown-heading block", i > 0 && "is-split")}>{o.group}</span>}
                <div id={`${list}-${i}`} role="option" aria-selected={o.value === value} aria-disabled={o.disabled || undefined} className={cx("p2-dropdown-option", i === active && "is-active", o.disabled && "is-disabled")}
                  tabIndex={-1}
                  onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault() /* typing stays in the search box */} onClick={() => choose(o)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(o); } }}>
                  <span className="p2-dropdown-check" aria-hidden />
                  {o.swatch && <Swatch colors={o.swatch} />}
                  <span className="p2-dropdown-label">{o.label}</span>
                  {o.hint && <span className={o.disabled ? "p2-soon" : "sp-hint"}>{o.hint}</span>}
                </div>
              </li>
            ))}
            {shown.length === 1 && q && <li className="sp-empty">Nothing matches “{q}”.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

function Swatch({ colors }: { colors: string[] }) {
  return <span className="sp-swatch" aria-hidden>{colors.slice(0, 4).map((c, i) => <i key={i} style={{ background: c }} />)}</span>;
}

/** Two number fields side by side. */
export function MinMax({ label, min, max, onChange }: { label: string; min: string; max: string; onChange: (min: string, max: string) => void }) {
  const clean = (v: string) => v.replace(/[^0-9]/g, "").slice(0, 7);
  return (
    <div className="sp-minmax">
      <input inputMode="numeric" className="sp-num" placeholder="min" aria-label={`${label}, at least`} value={min} onChange={(e) => onChange(clean(e.target.value), max)} />
      <input inputMode="numeric" className="sp-num" placeholder="max" aria-label={`${label}, at most`} value={max} onChange={(e) => onChange(min, clean(e.target.value))} />
    </div>
  );
}

/** A row of small toggle chips (one choice, click again to clear). */
export function ChipChoice({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(value === v ? "" : v)} className={cx("sp-chip", value === v && "sp-chip-on")}>{l}</button>
      ))}
    </div>
  );
}
