/**
 * TierEditor: S..E tier rows with a show/hide switch, a live example label and the items in the
 * tier. Drag an item to another row, or use its menu (keyboard and touch friendly).
 */
import { useState } from "react";
import type { Style } from "@filter/style";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { cx } from "@/utils/cx";
import { ItemLabel } from "./item-label";

export interface TierRow {
  id: string;
  name: string; // "S tier"
  look: Style;
  items: string[];
  moved?: string[]; // items the player moved here
}

export interface TierEditorProps {
  rows: TierRow[];
  onMove: (item: string, toRow: string) => void;
  onToggle: (row: string, shown: boolean) => void;
  isDisabled?: boolean;
}

export function TierEditor({ rows, onMove, onToggle, isDisabled }: TierEditorProps) {
  const [over, setOver] = useState<string | null>(null);
  if (!rows.length) return <p className="rounded-lg border border-secondary p-6 text-center text-sm text-tertiary">This list has no tiers.</p>;
  return (
    <ul className="flex flex-col divide-y divide-secondary overflow-hidden rounded-lg border border-secondary">
      {rows.map((r) => (
        <li
          key={r.id}
          className={cx("grid gap-3 bg-secondary p-3 md:grid-cols-[180px_1fr]", over === r.id && "bg-tertiary", isDisabled && "opacity-60")}
          onDragOver={(e) => { if (!isDisabled) { e.preventDefault(); setOver(r.id); } }}
          onDragLeave={() => setOver(null)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(null);
            const item = e.dataTransfer.getData("text/x-item");
            if (item && !isDisabled) onMove(item, r.id);
          }}
        >
          <div className="flex flex-col gap-2">
            <ItemLabel text={r.name} look={{ ...r.look, hide: false }} scale={0.8} />
            <Checkbox size="sm" label="Shown" isSelected={!r.look.hide} isDisabled={isDisabled} onChange={(v) => onToggle(r.id, v)} />
          </div>
          <div className="flex flex-wrap content-start gap-1.5">
            {r.items.length === 0 && <span className="text-xs text-tertiary">Drop items here</span>}
            {r.items.map((item) => (
              <div
                key={item}
                draggable={!isDisabled}
                onDragStart={(e) => e.dataTransfer.setData("text/x-item", item)}
                className={cx("group inline-flex items-center gap-1", r.moved?.includes(item) && "rounded-md outline-1 outline-dashed outline-brand")}
              >
                <ItemLabel text={item} look={{ ...r.look, hide: false }} scale={0.62} showIcon={false} />
                <label className="sr-only" htmlFor={`mv-${r.id}-${item}`}>{`Move ${item} to`}</label>
                <select
                  id={`mv-${r.id}-${item}`}
                  disabled={isDisabled}
                  value={r.id}
                  onChange={(e) => onMove(item, e.target.value)}
                  className="w-5 cursor-pointer rounded border border-secondary bg-primary text-[10px] text-tertiary opacity-60 group-hover:opacity-100 focus:opacity-100"
                  title={`Move ${item} to another tier`}
                >
                  {rows.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </div>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}
